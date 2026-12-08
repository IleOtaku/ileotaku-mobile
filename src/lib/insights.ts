import { collection, documentId, getDocs, orderBy, query, where } from 'firebase/firestore';
import { firebase } from './firebase';
import type { CreatorPost } from '@/shared/webTypes';

/** Creator insights, reading the same analytics/{workId}/daily counters the website's dashboard
 * does (readable only by the work's author). */
export interface DailyReadPoint { date: string; reads: number }

const dayKey = (d: Date) => d.toISOString().slice(0, 10);

export async function dailyReads(workId: string, days: number | null): Promise<DailyReadPoint[]> {
  const col = collection(firebase().db, 'analytics', workId, 'daily');
  const q = days === null ? query(col, orderBy(documentId()))
    : query(col, where(documentId(), '>=', dayKey(new Date(Date.now() - (days - 1) * 86_400_000))), orderBy(documentId()));
  const snap = await getDocs(q).catch(() => null);
  return snap ? snap.docs.map(d => ({ date: d.id, reads: Number(d.data().reads) || 0 })) : [];
}

export function mergeDailyReads(series: DailyReadPoint[][]): DailyReadPoint[] {
  const byDate = new Map<string, number>();
  for (const points of series) for (const p of points) byDate.set(p.date, (byDate.get(p.date) ?? 0) + p.reads);
  return [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, reads]) => ({ date, reads }));
}

/** Every day in the window, zeros included, so the chart has no gaps. */
export function fillDays(points: DailyReadPoint[], days: number, today = new Date()): DailyReadPoint[] {
  const known = new Map(points.map(p => [p.date, p.reads]));
  return Array.from({ length: days }, (_, i) => {
    const date = dayKey(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - (days - 1 - i))));
    return { date, reads: known.get(date) ?? 0 };
  });
}

/** Percentage change, or null when there's nothing to compare against. */
export function pctChange(current: number, previous: number): number | null {
  if (previous === 0) return current > 0 ? 100 : null;
  return Math.round(((current - previous) / previous) * 100);
}

/** New followers this calendar month and last, from users/{uid}/followerEvents. */
export async function followerGain(uid: string, now = new Date()) {
  const snap = await getDocs(collection(firebase().db, 'users', uid, 'followerEvents')).catch(() => null);
  const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const thisKey = key(now), lastKey = key(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  let thisMonth = 0, lastMonth = 0;
  snap?.docs.forEach(d => {
    const at = d.data().followedAt;
    if (typeof at !== 'string') return;
    if (at.startsWith(thisKey)) thisMonth += 1; else if (at.startsWith(lastKey)) lastMonth += 1;
  });
  return { thisMonth, lastMonth };
}

/** Totals across a creator's feed posts, plus the best performers by views. */
export function postTotals(posts: CreatorPost[], top = 5) {
  const views = posts.reduce((n, p) => n + (p.viewCount ?? 0), 0);
  const likes = posts.reduce((n, p) => n + (Array.isArray(p.likes) ? p.likes.length : 0), 0);
  const comments = posts.reduce((n, p) => n + (p.commentCount ?? 0), 0);
  const shares = posts.reduce((n, p) => n + (p.shareCount ?? 0), 0);
  const best = [...posts].sort((a, b) => (b.viewCount ?? 0) - (a.viewCount ?? 0)).slice(0, top);
  return { views, likes, comments, shares, best, engagement: views > 0 ? Math.round(((likes + comments + shares) / views) * 1000) / 10 : 0 };
}

export function compactNumber(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1)}K`;
  return String(n);
}
