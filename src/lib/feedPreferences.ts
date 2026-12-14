import AsyncStorage from '@react-native-async-storage/async-storage';
import { FEATURE_CAP, featureKeys, featureKind, isFeatureKey, type FeaturePost } from '@/shared/feedFeatures';

/**
 * The For You interest model, on this device only (mirrors the web's lib/feedPreferences.ts). It
 * learns from how someone watches: fast scroll-pasts are skips; staying, finishing and rewatching are
 * interest; likes, comments, saves, shares and follows count most. Scores fade with a two-week
 * half-life and go along with each For You request. Nothing is stored on a server.
 */
export type FeedSignal =
  | 'skip' | 'linger' | 'completion' | 'replay'
  | 'like' | 'comment' | 'save' | 'share' | 'follow' | 'profileVisit'
  | 'notInterested';

export const SIGNAL_POINTS: Record<FeedSignal, number> = {
  skip: -2, linger: 1.5, completion: 3, replay: 3,
  like: 5, comment: 5, save: 6, share: 7, follow: 9, profileVisit: 3,
  notInterested: -15,
};
const KIND_SCALE: Record<string, number> = { f: 0.25, ai: 0.5 };
const POSITIVE: ReadonlySet<FeedSignal> = new Set(['completion', 'replay', 'like', 'comment', 'save', 'share', 'follow']);
const HALF_LIFE_DAYS = 14;
const MAX_FEATURES = 300;
const MAX_RECENT = 40;

export interface InterestState {
  v: 3;
  at: number;
  features: Record<string, number>;
  recent: string[];
  hiddenPostIds: string[];
  seen: string[];
}
type SignalPost = FeaturePost & { id: string };

const blank = (): InterestState => ({ v: 3, at: Date.now(), features: {}, recent: [], hiddenPostIds: [], seen: [] });
const keyFor = (uid?: string | null) => `ileotaku-feed-preferences-v3:${uid ?? 'guest'}`;
const strings = (v: unknown, max: number) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(-max) : []);

export function decayed(features: Record<string, number>, at: number, now: number): Record<string, number> {
  const days = Math.max(0, (now - at) / 86_400_000);
  if (days < 0.01) return { ...features };
  const factor = Math.pow(0.5, days / HALF_LIFE_DAYS);
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(features)) if (Math.abs(v * factor) >= 0.05) out[k] = v * factor;
  return out;
}

export function applySignal(state: InterestState, post: SignalPost, signal: FeedSignal, now: number): InterestState {
  const features = decayed(state.features, state.at, now);
  const amount = SIGNAL_POINTS[signal];
  for (const key of featureKeys(post)) {
    const next = (features[key] ?? 0) + amount * (KIND_SCALE[featureKind(key)] ?? 1);
    features[key] = Math.max(-FEATURE_CAP, Math.min(FEATURE_CAP, next));
  }
  const pruned = Object.fromEntries(Object.entries(features).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, MAX_FEATURES));
  let recent = state.recent;
  if (POSITIVE.has(signal)) recent = [...recent.filter(id => id !== post.id), post.id].slice(-MAX_RECENT);
  if (signal === 'skip' || signal === 'notInterested') recent = recent.filter(id => id !== post.id);
  let hiddenPostIds = state.hiddenPostIds;
  if (signal === 'notInterested' && !hiddenPostIds.includes(post.id)) hiddenPostIds = [...hiddenPostIds, post.id].slice(-500);
  return { ...state, at: now, features: pruned, recent, hiddenPostIds };
}

export function dwellSignal(ms: number, opts: { video: boolean; fraction?: number }): FeedSignal | null {
  if (!Number.isFinite(ms) || ms < 0) return null;
  if (opts.video) {
    const f = typeof opts.fraction === 'number' && Number.isFinite(opts.fraction) ? opts.fraction : 0;
    if (ms < 1500 || (f < 0.2 && ms < 4000)) return 'skip';
    if (f >= 0.5 && f < 0.8) return 'linger';
    return null;
  }
  if (ms < 1200) return 'skip';
  if (ms >= 7000) return 'linger';
  return null;
}

function parse(raw: string | null): InterestState {
  try {
    const data = JSON.parse(raw ?? 'null') as Partial<InterestState> | null;
    if (!data || data.v !== 3) return blank();
    const features: Record<string, number> = {};
    for (const [k, n] of Object.entries(data.features ?? {})) {
      if (isFeatureKey(k) && typeof n === 'number' && Number.isFinite(n)) features[k] = Math.max(-FEATURE_CAP, Math.min(FEATURE_CAP, n));
    }
    return { v: 3, at: typeof data.at === 'number' ? data.at : Date.now(), features, recent: strings(data.recent, MAX_RECENT), hiddenPostIds: strings(data.hiddenPostIds, 500), seen: strings(data.seen, 500) };
  } catch { return blank(); }
}

// Reads are synchronous from memory once loaded; writes go to storage in the background.
const cache = new Map<string, InterestState>();
const loading = new Map<string, Promise<InterestState>>();

export function loadFeedInterests(uid?: string | null): Promise<InterestState> {
  const key = keyFor(uid);
  const have = cache.get(key);
  if (have) return Promise.resolve(have);
  let pending = loading.get(key);
  if (!pending) {
    pending = AsyncStorage.getItem(key).then(parse, () => blank()).then(state => {
      // A signal recorded while loading wins over what was on disk.
      const current = cache.get(key) ?? state;
      cache.set(key, current);
      loading.delete(key);
      return current;
    });
    loading.set(key, pending);
  }
  return pending;
}

function update(uid: string | null | undefined, change: (state: InterestState) => InterestState) {
  const key = keyFor(uid);
  const next = change(cache.get(key) ?? blank());
  cache.set(key, next);
  void AsyncStorage.setItem(key, JSON.stringify(next)).catch(() => {});
}

export function recordFeedSignal(uid: string | null | undefined, post: SignalPost, signal: FeedSignal) {
  if (!post?.id) return;
  update(uid, state => applySignal(state, post, signal, Date.now()));
}

export function recordDwell(uid: string | null | undefined, post: SignalPost, ms: number, opts: { video: boolean; fraction?: number }) {
  const signal = dwellSignal(ms, opts);
  if (signal) recordFeedSignal(uid, post, signal);
}

export function markSeen(uid: string | null | undefined, postId: string) {
  update(uid, state => ({ ...state, seen: [...state.seen.filter(id => id !== postId), postId].slice(-500) }));
}

/** What goes with each For You request. */
export async function feedRequestContext(uid?: string | null) {
  const state = await loadFeedInterests(uid);
  return {
    seen: state.seen.slice(-500),
    hiddenPosts: state.hiddenPostIds.slice(-500),
    interests: { features: decayed(state.features, state.at, Date.now()), recent: state.recent },
  };
}

export async function resetFeedInterests(uid?: string | null) {
  const state = await loadFeedInterests(uid);
  update(uid, () => ({ ...blank(), hiddenPostIds: state.hiddenPostIds }));
}

export type TopInterests = { tags: string[]; creators: string[]; sounds: string[]; works: string[] };
/** What the feed has learned this person is into (on this device only), strongest first. */
export async function topInterests(uid?: string | null, max = 6): Promise<TopInterests> {
  const state = await loadFeedInterests(uid), features = decayed(state.features, state.at, Date.now());
  const top = (prefix: string) => Object.entries(features).filter(([k, v]) => k.startsWith(prefix) && v >= 3).sort((a, b) => b[1] - a[1]).slice(0, max).map(([k]) => k.slice(prefix.length));
  return { tags: top('t:'), creators: top('c:'), sounds: top('s:'), works: top('w:') };
}
/** "Show less of this": drop one learned interest. */
export async function forgetInterest(uid: string | null | undefined, key: string) {
  if (!/^(t|c|s|w):.{1,120}$/.test(key)) return;
  await loadFeedInterests(uid);
  update(uid, state => { const features = decayed(state.features, state.at, Date.now()); features[key] = Math.min(features[key] ?? 0, -10); return { ...state, at: Date.now(), features }; });
}
