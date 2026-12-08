import type { AnimationEpisode } from '@/shared/animationTypes';

export interface EpisodeFacts { duration: number; width?: number; height?: number; bytes?: number }
export const MAX_EPISODE_SECONDS = 2 * 60 * 60;
export const MAX_EPISODE_BYTES = 500 * 1024 * 1024;

/** What a reviewer (and a viewer) will notice about an episode file before it's uploaded. */
export function episodeChecks(f: EpisodeFacts) {
  const out: { level: 'ok' | 'tip' | 'error'; text: string }[] = [];
  if (!Number.isFinite(f.duration) || f.duration <= 0) out.push({ level: 'error', text: 'This video didn’t report a length. Export it again as MP4.' });
  else if (f.duration > MAX_EPISODE_SECONDS) out.push({ level: 'error', text: 'Episodes can be up to two hours long.' });
  else if (f.duration < 20) out.push({ level: 'tip', text: 'Under 20 seconds. Short clips do better in the feed than as episodes.' });
  else out.push({ level: 'ok', text: `Length is fine (${Math.round(f.duration / 60) || '<1'} min).` });
  const short = f.width && f.height ? Math.min(f.width, f.height) : 0;
  if (short) {
    if (short < 360) out.push({ level: 'error', text: `${short}p is too low to review. Export at 720p or higher.` });
    else if (short < 720) out.push({ level: 'tip', text: `${short}p will look soft on big screens. 1080p is best.` });
    else out.push({ level: 'ok', text: `${short}p looks sharp.` });
    if (f.height! > f.width!) out.push({ level: 'tip', text: 'This is a vertical video. The screening room plays episodes in landscape.' });
  }
  if (f.bytes && f.bytes > MAX_EPISODE_BYTES) out.push({ level: 'error', text: 'Episodes can be up to 500 MB. Export at a lower bitrate.' });
  return out;
}
export const blocking = (f: EpisodeFacts | null) => !!f && episodeChecks(f).some(c => c.level === 'error');

/** A project's numbers for the studio: what's live, waiting, needing changes, and total runtime. */
export function projectStats(episodes: Pick<AnimationEpisode, 'status' | 'durationSeconds' | 'episodeNumber'>[]) {
  const live = episodes.filter(e => e.status === 'approved').length, waiting = episodes.filter(e => e.status === 'pending').length;
  const changes = episodes.filter(e => e.status === 'rejected').length;
  const runtime = episodes.filter(e => e.status !== 'removed').reduce((n, e) => n + (Number.isFinite(e.durationSeconds) ? e.durationSeconds : 0), 0);
  const numbers = new Set(episodes.filter(e => e.status !== 'removed').map(e => e.episodeNumber));
  const max = Math.max(0, ...numbers), gaps: number[] = [];
  for (let n = 1; n < max && gaps.length < 10; n++) if (!numbers.has(n)) gaps.push(n);
  return { live, waiting, changes, runtime, gaps, next: max + 1 };
}
export function runtimeLabel(seconds: number) {
  const m = Math.round(seconds / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}
