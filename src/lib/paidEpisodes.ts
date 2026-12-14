import { api } from './api';
import { safeMediaUrl } from './policy';
import type { AnimationEpisode } from '@/shared/animationTypes';

type Episode = Pick<AnimationEpisode, 'videoUrl' | 'playback' | 'price' | 'access' | 'protected'>;

/** A paid episode this viewer hasn't unlocked (and doesn't own, or watch free as staff). */
export function episodeLocked(episode: Episode | undefined) {
  return !!episode && (episode.price ?? 0) > 0 && episode.access === 'locked';
}

/** Paid and watchable: the video is private, so the player needs a signed link first. */
export function needsSignedLink(episode: Episode | undefined) {
  return !!episode && episode.protected === true && !episode.playback && !episodeLocked(episode);
}

/** The stream to play: the adaptive HLS stream when there is one, else the MP4 (or, from older
 * servers, the original upload). */
export function episodeSource(episode: Episode | undefined) {
  if (!episode) return undefined;
  return safeMediaUrl(episode.playback?.hls ?? undefined) ?? safeMediaUrl(episode.playback?.file) ?? safeMediaUrl(episode.videoUrl);
}

export function coinsLabel(n: number) {
  return `${n} coin${n === 1 ? '' : 's'}`;
}

/** A fresh signed link for a paid episode the viewer may watch (they expire after a few hours). */
export async function paidEpisodeLink(seriesId: string, episodeId: string, signal?: AbortSignal) {
  const result = await api<{ playback?: { file?: string } }>('/api/animation/playback', { seriesId, episodeId }, false, signal);
  const url = safeMediaUrl(result.playback?.file);
  if (!url) throw Error('This episode couldn’t start. Try again.');
  return url;
}

/** Unlocks with Purchased Coins or Platinum credits. The server sets the price. */
export function unlockEpisode(seriesId: string, episodeId: string, method: 'coins' | 'credits') {
  return api<{ success: boolean; balance?: number; creditsLeft?: number }>('/api/animation/unlock', { seriesId, episodeId, method });
}
