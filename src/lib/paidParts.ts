import { API_ORIGIN } from './config';
import { safeMediaUrl } from './policy';
import type { CreatorPost } from '@/shared/webTypes';

/** A paid AI Shorts series part, as the feed sees it (web docs/paid-episodes.md). */
export interface PaidPart {
  postId: string;
  seriesId: string | null;
  part: number | null;
  /** Coins at the time the post was read. The website shows the viewer's exact price. */
  coins: number;
}

const ID = /^[A-Za-z0-9_-]{1,128}$/;

/**
 * The server removes `videoUrl` from a part once its creator prices it, so it can only be played
 * through signed links. Such a post has nothing for the feed player and needs a locked card.
 */
export function paidPart(post: Pick<CreatorPost, 'id' | 'videoUrl' | 'paidMedia' | 'paidCoins' | 'seriesId' | 'seriesPart'>): PaidPart | null {
  if (post.paidMedia !== true || safeMediaUrl(post.videoUrl)) return null;
  const coins = typeof post.paidCoins === 'number' && Number.isInteger(post.paidCoins) && post.paidCoins >= 0 ? post.paidCoins : 0;
  const seriesId = typeof post.seriesId === 'string' && ID.test(post.seriesId) ? post.seriesId : null;
  const part = typeof post.seriesPart === 'number' && Number.isInteger(post.seriesPart) && post.seriesPart > 0 ? post.seriesPart : null;
  return { postId: post.id, seriesId, part, coins };
}

export const paidPartPrice = (coins: number) => coins > 0 ? `${coins} ${coins === 1 ? 'coin' : 'coins'}` : 'Free with an account';

/** Where the part plays: the series player on the website opens at that part. */
export function paidPartLink(part: PaidPart): string {
  if (!part.seriesId) return `${API_ORIGIN}/feed/${encodeURIComponent(part.postId)}`;
  const query = part.part ? `?part=${part.part}` : '';
  return `${API_ORIGIN}/feed/series/${encodeURIComponent(part.seriesId)}${query}`;
}
