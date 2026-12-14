import { api } from './api';
import { firebaseReady } from './config';
import { firebase } from './firebase';
import type { CreatorPost } from '@/shared/webTypes';

/**
 * AI Shorts series, through the website's /api/series routes (web lib/seriesClient.ts):
 * parts in order, resume across devices, follow for new parts and "continue watching".
 */
export const NEW_PART_DAYS = 7;

export interface ShortSeries {
  id: string;
  ownerUid: string;
  ownerName: string;
  ownerHandle?: string | null;
  title: string;
  description: string;
  coverUrl: string | null;
  partCount: number;
  followerCount: number;
  complete: boolean;
  aiGenerated: boolean;
  createdAt: string;
  updatedAt: string;
  lastPartAt: string | null;
}
export interface SeriesPartSummary {
  postId: string;
  part: number;
  posterUrl: string | null;
  duration: number | null;
  caption: string;
  createdAt: string;
  viewCount: number;
  paidPrice?: number;
  paidAccess?: 'free' | 'owner' | 'unlocked' | 'complimentary' | 'locked';
}
export interface SeriesViewerState { following: boolean; watched: number[]; lastPart: number | null; resumePart: number }
export interface ContinueSeriesItem { seriesId: string; title: string; coverUrl: string | null; ownerName: string; nextPart: number; partCount: number; newParts: number }
export interface SeriesDetail { series: ShortSeries; parts: SeriesPartSummary[]; posts: CreatorPost[]; viewer: SeriesViewerState }

const ID = /^[A-Za-z0-9_-]{1,128}$/;
const signedIn = () => firebaseReady && !!firebase().auth.currentUser;
const path = (id: string) => {
  if (!ID.test(id)) throw Error('This series link isn’t valid.');
  return `/api/series/${encodeURIComponent(id)}`;
};

/** Works signed out too (no progress or follow state then). */
export const seriesDetail = async (id: string) => api<SeriesDetail>(path(id), undefined, signedIn());
export const seriesByCreator = async (uid: string) => (await api<{ series: ShortSeries[] }>(`/api/series?owner=${encodeURIComponent(uid)}`, undefined, signedIn())).series ?? [];
export const followSeries = async (id: string, follow: boolean) => (await api<{ following: boolean }>(path(id), { action: follow ? 'follow' : 'unfollow' })).following;

/** Best effort: progress never interrupts watching. */
export async function markPartWatched(id: string, part: number): Promise<SeriesViewerState | null> {
  if (!signedIn() || !Number.isInteger(part) || part < 1) return null;
  try { return (await api<{ viewer: SeriesViewerState }>(path(id), { action: 'progress', part })).viewer; } catch { return null; }
}
export async function continueWatching(): Promise<ContinueSeriesItem[]> {
  if (!signedIn()) return [];
  return (await api<{ items: ContinueSeriesItem[] }>('/api/series/continue')).items ?? [];
}

/** "Part 3 of 7", or "Part 3" when the total isn't known. */
export function partLabel(part: number | null | undefined, partCount?: number | null): string {
  if (!part) return '';
  return partCount && partCount >= part ? `Part ${part} of ${partCount}` : `Part ${part}`;
}
export function partDuration(seconds: number | null): string {
  if (!seconds || seconds < 1) return '';
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
/** The binge player's posts in part order, each with its (gap-free) part number. */
export function seriesPosts(detail: Pick<SeriesDetail, 'parts' | 'posts'>): (CreatorPost & { seriesPart: number })[] {
  const byId = new Map(detail.posts.map(post => [post.id, post]));
  return detail.parts.flatMap(part => { const post = byId.get(part.postId); return post ? [{ ...post, seriesPart: part.part }] : []; });
}
