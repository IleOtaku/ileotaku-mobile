import { api, ApiError } from './api';
import { firebase } from './firebase';
import { safeMediaUrl } from './policy';
import {
  animationIdIsSafe,
  VALID_RIGHTS,
  type AnimationEpisode,
  type AnimationSeries,
  type AnimationStatus,
  type RightsBasis,
} from '@/shared/animationTypes';

export interface AnimationDraft {
  title: string;
  synopsis: string;
  rightsBasis: RightsBasis;
  rightsEvidenceUrl: string;
  license: string;
  licenseUrl: string;
  attribution: string;
  rightsAccepted: boolean;
}
export function assertAnimationAccount(uid: string) {
  if (!uid || firebase().auth.currentUser?.uid !== uid)
    throw Error('Your account changed. Reopen Animation Studio to continue.');
}
function checkedId(id: string) {
  if (!animationIdIsSafe(id)) throw Error('This animation could not be found.');
  return encodeURIComponent(id);
}
export function animationDraftError(input: AnimationDraft) {
  if (input.title.trim().length < 3 || input.title.length > 150)
    return 'Give your animation a title of 3–150 characters.';
  if (input.synopsis.trim().length < 20 || input.synopsis.length > 3000)
    return 'Add a synopsis of 20–3,000 characters.';
  if (!VALID_RIGHTS.includes(input.rightsBasis) || !input.rightsAccepted)
    return 'Confirm your rights to the animation, voices and music.';
  const evidence = safeMediaUrl(input.rightsEvidenceUrl);
  if (
    !evidence ||
    input.rightsEvidenceUrl.length < 12 ||
    input.rightsEvidenceUrl.length > 1000 ||
    ['localhost', '127.0.0.1'].includes(new URL(evidence).hostname)
  )
    return 'Add an HTTPS link to your portfolio, license or written permission.';
  if (input.licenseUrl && !safeMediaUrl(input.licenseUrl))
    return 'Use an HTTPS link for the license.';
  return '';
}
export async function animationCatalog(signal?: AbortSignal) {
  const result = await api<{ series: AnimationSeries[] }>(
    '/api/animation',
    undefined,
    false,
    signal,
  );
  return result.series.filter((series) => series.status === 'approved');
}
export async function myAnimations(uid: string, signal?: AbortSignal) {
  assertAnimationAccount(uid);
  const result = await api<{ series: AnimationSeries[] }>(
    '/api/animation?mine=1',
    undefined,
    true,
    signal,
  );
  assertAnimationAccount(uid);
  return result.series
    .filter((series) => series.authorId === uid)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
export async function animationDetail(id: string, signal?: AbortSignal) {
  const result = await api<{ series: AnimationSeries }>(
    `/api/animation?id=${checkedId(id)}`,
    undefined,
    false,
    signal,
  );
  if (result.series.id !== id || result.series.status !== 'approved')
    throw Error('This animation is unavailable.');
  return result.series;
}
export async function animationEpisodes(
  id: string,
  uid?: string,
  signal?: AbortSignal,
) {
  if (uid) assertAnimationAccount(uid);
  const result = await api<{ episodes: AnimationEpisode[] }>(
    `/api/animation/episodes?seriesId=${checkedId(id)}${uid ? '&mine=1' : ''}`,
    undefined,
    !!uid,
    signal,
  );
  if (uid) assertAnimationAccount(uid);
  return result.episodes
    .filter(
      (episode) =>
        episode.seriesId === id && (!!uid || episode.status === 'approved'),
    )
    .sort((a, b) => a.episodeNumber - b.episodeNumber);
}
export async function createAnimation(
  uid: string,
  input: AnimationDraft,
  signal?: AbortSignal,
) {
  assertAnimationAccount(uid);
  const error = animationDraftError(input);
  if (error) throw Error(error);
  return api<{ id: string; status: AnimationStatus }>(
    '/api/animation',
    {
      ...input,
      title: input.title.trim(),
      synopsis: input.synopsis.trim(),
      rightsEvidenceUrl: input.rightsEvidenceUrl.trim(),
    },
    true,
    signal,
  );
}
export async function submitAnimationEpisode(
  uid: string,
  input: {
    seriesId: string;
    title: string;
    episodeNumber: number;
    videoUrl: string;
    publicId: string;
    durationSeconds: number;
    rightsAccepted: boolean;
  },
  signal?: AbortSignal,
) {
  assertAnimationAccount(uid);
  checkedId(input.seriesId);
  if (
    !input.rightsAccepted ||
    input.title.trim().length < 2 ||
    input.title.length > 160 ||
    !Number.isInteger(input.episodeNumber) ||
    input.episodeNumber < 1 ||
    input.episodeNumber > 10000
  )
    throw Error(
      'Confirm your rights and add an episode title and number (1–10,000).',
    );
  if (
    !safeMediaUrl(input.videoUrl) ||
    !input.publicId.startsWith(`animations/${uid}/${input.seriesId}/`)
  )
    throw Error('Upload the episode from Animation Studio first.');
  try {
    return await api<{ id: string; status: AnimationStatus }>(
      '/api/animation/episodes',
      { ...input, title: input.title.trim() },
      true,
      signal,
    );
  } catch (error) {
    // Deterministic server IDs allow a lost-response retry to recognise its own accepted upload.
    if (error instanceof ApiError && error.status === 409) {
      const existing = await animationEpisodes(input.seriesId, uid, signal);
      const accepted = existing.find(
        (episode) =>
          episode.episodeNumber === input.episodeNumber &&
          episode.videoUrl === input.videoUrl,
      );
      if (accepted) return { id: accepted.id, status: accepted.status };
    }
    throw error;
  }
}
export async function animationReviewQueue(uid: string, signal?: AbortSignal) {
  assertAnimationAccount(uid);
  const result = await api<{
    series: AnimationSeries[];
    episodes: AnimationEpisode[];
  }>('/api/animation/review', undefined, true, signal);
  assertAnimationAccount(uid);
  return result;
}
export async function reviewAnimation(
  uid: string,
  input: {
    kind: 'series' | 'episode';
    seriesId: string;
    episodeId?: string;
    action: 'approve' | 'reject' | 'remove';
    reason: string;
  },
) {
  assertAnimationAccount(uid);
  checkedId(input.seriesId);
  if (input.kind === 'episode') checkedId(input.episodeId ?? '');
  return api<{ status: AnimationStatus }>('/api/animation/review', input);
}
export async function reportAnimation(
  uid: string,
  seriesId: string,
  episodeId: string,
  reason: string,
) {
  assertAnimationAccount(uid);
  checkedId(seriesId);
  if (episodeId) checkedId(episodeId);
  if (reason.trim().length < 15)
    throw Error('Describe the issue in at least 15 characters.');
  return api('/api/animation/report', {
    seriesId,
    episodeId,
    reason: reason.trim().slice(0, 2500),
  });
}
export interface AnimationReport {
  id: string;
  seriesId: string;
  episodeId?: string;
  reporterUid: string;
  reason: string;
  reportedAt: string;
}
export async function animationReports(uid: string, signal?: AbortSignal) {
  assertAnimationAccount(uid);
  const result = await api<{ reports: AnimationReport[] }>(
    '/api/animation/report',
    undefined,
    true,
    signal,
  );
  assertAnimationAccount(uid);
  return result.reports;
}
export async function resolveAnimationReport(
  uid: string,
  id: string,
  status: 'resolved' | 'dismissed',
  note: string,
) {
  assertAnimationAccount(uid);
  if (!/^[A-Za-z0-9_-]{1,420}$/.test(id))
    throw Error('This report is unavailable.');
  return api(
    '/api/animation/report',
    { id, status, note: note.slice(0, 600) },
    true,
    undefined,
    'PATCH',
  );
}

/** Receipts follow actual active playback; seeks, pauses and preview screens cannot manufacture one. */
export function createWatchTracker(
  record: (action: 'start' | 'complete') => Promise<unknown>,
) {
  let started = false,
    starting: Promise<void> | null = null,
    counted = false,
    completing = false;
  let watched = 0,
    lastMedia: number | null = null,
    lastWall: number | null = null,
    disposed = false;
  return {
    start() {
      if (disposed || started || starting) return starting;
      starting = Promise.resolve()
        .then(() => record('start'))
        .then(() => {
          if (!disposed) started = true;
        })
        .catch(() => {})
        .finally(() => {
          starting = null;
        });
      return starting;
    },
    progress(time: number, playing: boolean, now = Date.now()) {
      if (disposed) return;
      if (!playing || !Number.isFinite(time)) {
        lastMedia = null;
        lastWall = null;
        return;
      }
      if (lastMedia !== null && lastWall !== null) {
        const wall = (now - lastWall) / 1000,
          media = time - lastMedia;
        if (wall > 0 && wall <= 2 && media > 0 && media <= wall * 3 + 0.5)
          watched += Math.min(wall, media);
      }
      lastMedia = time;
      lastWall = now;
      if (started && watched >= 20 && !counted && !completing) {
        completing = true;
        void Promise.resolve()
          .then(() => record('complete'))
          .then(() => {
            counted = true;
          })
          .catch(() => {})
          .finally(() => {
            completing = false;
          });
      }
    },
    dispose() {
      disposed = true;
    },
  };
}
