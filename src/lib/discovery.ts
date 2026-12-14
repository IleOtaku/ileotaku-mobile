import { collection, deleteDoc, doc, getDoc, getDocs, increment, limit, orderBy, query, setDoc, where, writeBatch } from 'firebase/firestore';
import { firebase } from './firebase';
import { normalizePost } from './social';
import { safeMediaUrl } from './policy';
import type { CreatorPost, Sound } from '@/shared/webTypes';

/* Sound pages and hashtag pages: the same Firestore reads and writes the web makes, so a favourite
   or a followed tag on the phone is the same one on ileotaku.com (and feeds the For You ranker). */

const asPost = (id: string, data: Record<string, unknown>) => normalizePost(data as unknown as CreatorPost, id);
const listed = (p: CreatorPost) => !p.isDraft && p.forYouEligible !== false;

export async function getSound(id: string): Promise<Sound | null> {
  const snap = await getDoc(doc(firebase().db, 'sounds', id));
  return snap.exists() ? ({ id: snap.id, ...snap.data() }) as Sound : null;
}

/** Every published post using a sound, most-viewed first (newest breaks ties). */
export async function postsUsingSound(id: string, cap = 90): Promise<CreatorPost[]> {
  const snap = await getDocs(query(collection(firebase().db, 'creatorFeed'), where('soundId', '==', id), limit(cap)));
  return sortByViews(snap.docs.map(d => asPost(d.id, d.data())).filter(listed));
}
export function sortByViews(posts: CreatorPost[]) {
  return [...posts].sort((a, b) => (b.viewCount ?? 0) - (a.viewCount ?? 0) || (a.createdAt < b.createdAt ? 1 : -1));
}

const favourite = (uid: string, id: string) => doc(firebase().db, 'users', uid, 'favoriteSounds', id);
export async function isFavoriteSound(uid: string, id: string) { return (await getDoc(favourite(uid, id))).exists(); }
export async function setSoundFavorite(uid: string, id: string, on: boolean) {
  if (on) await setDoc(favourite(uid, id), { addedAt: new Date().toISOString() });
  else await deleteDoc(favourite(uid, id));
}
export async function favoriteSounds(uid: string): Promise<Sound[]> {
  const snap = await getDocs(query(collection(firebase().db, 'users', uid, 'favoriteSounds'), limit(100)));
  const sounds = await Promise.all(snap.docs.map(d => getSound(d.id).catch(() => null)));
  return sounds.filter((s): s is Sound => !!s);
}

/** The most-used public sounds, the same query the web's sound picker makes. */
export async function popularSounds(count = 30): Promise<Sound[]> {
  const snap = await getDocs(query(collection(firebase().db, 'sounds'), where('isPublic', '==', true), orderBy('usageCount', 'desc'), limit(count)));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }) as Sound).filter(s => !!safeMediaUrl(s.url));
}

/** "#Manga" and "#manga" are one tag, exactly as the web extracts them at post time. */
export const normalTag = (tag: string) => tag.replace(/^#/, '').toLowerCase();

/** Hot first: engagement decays with age, the web's hashtag ranking. */
export function hashtagHotness(p: CreatorPost, now = Date.now()) {
  const ageHours = Math.max(0, (now - new Date(p.createdAt).getTime()) / 3_600_000) || 0;
  return ((p.likes?.length ?? 0) + 2 * (p.commentCount ?? 0) + 3 * (p.shareCount ?? 0) + 1) / Math.pow(ageHours + 2, 1.2);
}
export async function postsWithTag(tag: string, cap = 60): Promise<CreatorPost[]> {
  const snap = await getDocs(query(collection(firebase().db, 'creatorFeed'), where('hashtags', 'array-contains', normalTag(tag)), limit(cap)));
  const now = Date.now();
  return snap.docs.map(d => asPost(d.id, d.data())).filter(p => !p.isDraft).sort((a, b) => hashtagHotness(b, now) - hashtagHotness(a, now));
}
export async function tagStats(tag: string) {
  const t = normalTag(tag), data = (await getDoc(doc(firebase().db, 'tags', t)).catch(() => null))?.data();
  return { tag: t, postCount: Number(data?.postCount ?? 0), followCount: Number(data?.followCount ?? 0) };
}
export async function isFollowingTag(uid: string, tag: string) {
  return (await getDoc(doc(firebase().db, 'users', uid, 'followedTags', normalTag(tag)))).exists();
}
/** The follow and the tag's follower count move in one batch; the rules refuse one without the other. */
export async function setTagFollow(uid: string, tag: string, follow: boolean) {
  const t = normalTag(tag), db = firebase().db, batch = writeBatch(db);
  const mine = doc(db, 'users', uid, 'followedTags', t), stats = doc(db, 'tags', t);
  if (follow) batch.set(mine, { tag: t, followedAt: new Date().toISOString() });
  else batch.delete(mine);
  batch.set(stats, { tag: t, followCount: increment(follow ? 1 : -1) }, { merge: true });
  await batch.commit();
}
export async function followedTags(uid: string) {
  return (await getDocs(collection(firebase().db, 'users', uid, 'followedTags'))).docs.map(d => d.id);
}

/** Splits a caption into plain text, #tags and @handles so each can be tapped. */
export type CaptionPart = { kind: 'text' | 'tag' | 'mention'; value: string };
export function captionParts(text: string): CaptionPart[] {
  const parts: CaptionPart[] = [], pattern = /([#@])(\w+)/g;
  let last = 0, m: RegExpExecArray | null;
  while ((m = pattern.exec(text))) {
    const before = m.index > 0 ? text[m.index - 1] : '';
    if (before && /\w/.test(before)) continue; // an email address or a#b is not a tag
    if (m.index > last) parts.push({ kind: 'text', value: text.slice(last, m.index) });
    parts.push({ kind: m[1] === '#' ? 'tag' : 'mention', value: m[2]! });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ kind: 'text', value: text.slice(last) });
  return parts;
}

/** A still for a post tile: the first photo, or a frame Cloudinary cuts from the video. */
export function postThumbnail(post: Pick<CreatorPost, 'attachments' | 'videoUrl'> & Partial<Pick<CreatorPost, 'videoCoverUrl' | 'videoPosterUrl'>>): string | undefined {
  const photo = (post.attachments ?? []).map(safeMediaUrl).find(Boolean);
  if (photo) return photo;
  const video = safeMediaUrl(post.videoUrl);
  // Paid series parts have no public video, only the cover still the server saved.
  if (!video) return safeMediaUrl(post.videoCoverUrl) ?? safeMediaUrl(post.videoPosterUrl);
  if (!video.includes('res.cloudinary.com') || !video.includes('/video/upload/')) return undefined;
  return video.replace('/video/upload/', '/video/upload/so_0.5,w_360,h_640,c_fill,q_auto/').replace(/\.(mp4|webm|mov|m3u8)(\?.*)?$/i, '.jpg$2');
}

/** A creator's own posts, newest first (the web profile's Posts tab). */
export async function postsByUser(uid: string, cap = 60): Promise<CreatorPost[]> {
  const snap = await getDocs(query(collection(firebase().db, 'creatorFeed'), where('uid', '==', uid), orderBy('createdAt', 'desc'), limit(cap)));
  return snap.docs.map(d => asPost(d.id, d.data())).filter(p => !p.isDraft && !(p as { isHidden?: boolean }).isHidden && !(p as { isDeleted?: boolean }).isDeleted);
}
/** What a creator reposted, newest first. Reposts of since-deleted posts are skipped. */
export async function repostsByUser(uid: string, cap = 30): Promise<CreatorPost[]> {
  const db = firebase().db;
  const marks = await getDocs(query(collection(db, 'users', uid, 'reposts'), orderBy('createdAt', 'desc'), limit(cap)));
  const posts = await Promise.all(marks.docs.map(m => getDoc(doc(db, 'creatorFeed', m.id)).then(s => s.exists() ? asPost(s.id, s.data()) : null).catch(() => null)));
  return posts.filter((p): p is CreatorPost => !!p && !p.isDraft);
}
