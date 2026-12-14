import { arrayRemove, doc, getDoc, updateDoc } from 'firebase/firestore';
import { File, Paths } from 'expo-file-system';
import { Asset, requestPermissionsAsync } from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { firebase } from './firebase';
import { api } from './api';
import { BOOST_TIERS } from '@/shared/boostConfig';
import { safeMediaUrl } from './policy';
import type { CreatorPost } from '@/shared/webTypes';

/** The website's limit (lib/creatorFeed.ts MAX_PINNED_POSTS). */
export const MAX_PINNED_POSTS = 3;

export async function pinPost(uid: string, postId: string) {
  const ref = doc(firebase().db, 'users', uid), current: string[] = (await getDoc(ref)).data()?.pinnedPosts ?? [];
  if (current.includes(postId)) return;
  if (current.length >= MAX_PINNED_POSTS) throw Error(`You can only pin ${MAX_PINNED_POSTS} posts. Unpin one first.`);
  await updateDoc(ref, { pinnedPosts: [...current, postId] });
}
export async function unpinPost(uid: string, postId: string) {
  await updateDoc(doc(firebase().db, 'users', uid), { pinnedPosts: arrayRemove(postId) });
}

export interface PostAnalytics { viewers: number; likes: number; comments: number; shares: number; reposts: number; saves: number; profileVisits: number; tips: number; engagementRate: number; avgWatchSeconds: number | null; completionRate: number | null }
const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
/** A creator's view of one post, from the counters the server keeps (same maths as the website). */
export function postAnalytics(post: Partial<CreatorPost> & { uniqueViewers?: number; tipCount?: number }): PostAnalytics {
  const likes = Array.isArray(post.likes) ? post.likes.length : 0;
  const viewers = Math.max(n(post.uniqueViewers ?? post.viewCount), likes);
  const comments = n(post.commentCount), shares = n(post.shareCount), reposts = n(post.repostCount), saves = n(post.bookmarkCount);
  const isVideo = post.mediaType === 'video' || !!post.videoUrl;
  return {
    viewers, likes, comments, shares, reposts, saves,
    profileVisits: n(post.profileVisitsFromPost), tips: n(post.tipCount ?? post.giftCoins),
    engagementRate: viewers > 0 ? (likes + comments + shares + reposts + saves) / viewers : 0,
    avgWatchSeconds: isVideo ? (viewers > 0 ? n(post.watchTime) / viewers : 0) : null,
    completionRate: isVideo ? (viewers > 0 ? Math.min(1, n(post.completedViews) / viewers) : 0) : null,
  };
}

/** Can this viewer save the post's media? Creators can turn downloads off; they can always save their own. */
export function canDownloadPost(post: CreatorPost, uid?: string) {
  const media = safeMediaUrl(post.videoUrl) ?? post.attachments.map(safeMediaUrl).find(Boolean);
  return !!media && post.paidMedia !== true && (!post.disableDownloads || post.uid === uid);
}

/** A Cloudinary delivery URL with the "IleOtaku @handle" mark in the corner, like the website's
 * download watermark. Returns the original URL for media that isn't on Cloudinary. */
export function watermarkedUrl(url: string, handle?: string | null) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' || u.hostname !== 'res.cloudinary.com' || !/\/(image|video)\/upload\//.test(u.pathname)) return url;
    const label = `IleOtaku${handle ? ` @${handle.replace(/[^\w.]/g, '').slice(0, 30)}` : ''}`;
    const text = encodeURIComponent(label).replace(/%2C/g, '%252C').replace(/%2F/g, '%252F');
    u.pathname = u.pathname.replace(/\/(image|video)\/upload\//, (_, kind: string) => `/${kind}/upload/l_text:Arial_34_bold:${text},co_white,o_80/fl_layer_apply,g_south_east,x_24,y_28/`);
    return u.toString();
  } catch { return url; }
}

/** Saves the post's video (or the photo on screen) to the phone's gallery, watermarked when the
 * creator keeps the watermark on. Falls back to the share sheet where saving isn't possible. */
export async function savePostMedia(post: CreatorPost, uid: string | undefined, photoIndex = 0): Promise<'gallery' | 'share'> {
  if (!canDownloadPost(post, uid)) throw Error('The creator turned off downloads for this post.');
  const video = safeMediaUrl(post.videoUrl), source = video ?? safeMediaUrl(post.attachments[photoIndex]) ?? post.attachments.map(safeMediaUrl).find(Boolean);
  if (!source) throw Error('This post has nothing to save.');
  const author = await getDoc(doc(firebase().db, 'users', post.uid)).then(row => row.data()).catch(() => undefined);
  const watermark = author?.creatorSettings?.videoWatermark !== false;
  const url = watermark ? watermarkedUrl(source, post.handle ?? author?.handle) : source;
  const extension = video ? 'mp4' : (new URL(source).pathname.match(/\.(jpe?g|png|webp|gif)$/i)?.[1] ?? 'jpg');
  const file = new File(Paths.cache, `ileotaku-${post.id.replace(/[^\w-]/g, '')}-${Date.now()}.${extension}`);
  try {
    await File.downloadFileAsync(url, file);
    if (Platform.OS === 'ios' || (Platform.OS === 'android' && Number(Platform.Version) >= 30)) {
      if (Platform.OS === 'ios') {
        const permission = await requestPermissionsAsync(true, [video ? 'video' : 'photo']);
        if (!permission.granted) throw Error('Allow saving photos in your phone settings.');
      }
      await Asset.create(file.uri);
      return 'gallery';
    }
    if (!(await Sharing.isAvailableAsync())) throw Error('Saving is unavailable on this device.');
    await Sharing.shareAsync(file.uri, { dialogTitle: 'Save or share this post' });
    return 'share';
  } finally { if (file.exists) file.delete(); }
}

export type BoostLevel = 1 | 2 | 3;
/** Whether a post is being promoted right now (a boost with no expiry never ran out). */
export function activeBoost(post: { boostLevel?: number; boostExpiresAt?: string | null }, now = Date.now()): { level: BoostLevel; until: string | null } | null {
  const level = post.boostLevel;
  if (level !== 1 && level !== 2 && level !== 3) return null;
  if (post.boostExpiresAt && !(Date.parse(post.boostExpiresAt) > now)) return null;
  return { level, until: post.boostExpiresAt ?? null };
}
/** The website's /api/coins/boost: spends Purchased Coins on the server, owner's posts only. */
export async function boostPost(postId: string, level: BoostLevel) {
  if (!BOOST_TIERS[level]) throw Error('Choose a boost.');
  return api<{ success: true; balance: number }>('/api/coins/boost', { postId, level });
}
