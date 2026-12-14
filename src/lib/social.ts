import { arrayRemove, arrayUnion, collection, deleteDoc, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query, runTransaction, serverTimestamp, setDoc, startAfter, updateDoc, writeBatch } from 'firebase/firestore';
import { firebase } from './firebase';
import { isPublicContent } from './policy';
import { viewerSees } from '@/shared/feedAlgorithm';
import type { Cursor } from './data';
import type { CreatorPost, FeedComment, FeedCommentMedia, UserProfile } from '@/shared/webTypes';

export async function blockedAuthors(uid: string | undefined, authors: string[]) {
  const blocked = new Set<string>();
  if (!uid) return blocked;
  const own = await getDocs(collection(firebase().db, 'users', uid, 'blocked'));
  own.docs.forEach(row => blocked.add(row.id));
  await Promise.all([...new Set(authors)].filter(author => author !== uid && !blocked.has(author)).map(async author => {
    const inverse = await getDoc(doc(firebase().db, 'users', author, 'blocked', uid));
    if (inverse.exists()) blocked.add(author);
  }));
  return blocked;
}
export async function creatorProfile(uid: string, viewerUid?: string) {
  const { db } = firebase();
  const [snap, blocked] = await Promise.all([getDoc(doc(db, 'users', uid)), blockedAuthors(viewerUid, [uid])]);
  if (blocked.has(uid)) return { profile: null, blocked: true };
  const profile = snap.exists() ? { ...snap.data(), uid } as UserProfile : null;
  return { profile: profile?.isBanned || snap.data()?.isDeleted ? null : profile, blocked: false };
}
export async function followCreator(uid: string, target: string, following: boolean) {
  if (uid === target) return;
  const { db } = firebase();
  if (!following && (await blockedAuthors(uid, [target])).has(target)) throw Error('This account isn’t available to follow.');
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', uid), { following: following ? arrayRemove(target) : arrayUnion(target) });
  batch.update(doc(db, 'users', target), { followers: following ? arrayRemove(uid) : arrayUnion(uid) });
  await batch.commit();
}
export async function blockCreator(uid: string, target: string) {
  if (uid === target) return;
  const { db } = firebase();
  // The block takes effect even if a deleted target can no longer have its graph cleaned up.
  await setDoc(doc(db, 'users', uid, 'blocked', target), { targetUid: target, blockedAt: serverTimestamp() });
  await Promise.allSettled([
    updateDoc(doc(db, 'users', uid), { following: arrayRemove(target), followers: arrayRemove(target) }),
    updateDoc(doc(db, 'users', target), { following: arrayRemove(uid), followers: arrayRemove(uid) }),
  ]);
}
export function saveFeedPost(uid: string, post: CreatorPost, saved: boolean) {
  const ref = doc(firebase().db, 'users', uid, 'savedPosts', post.id);
  return saved ? deleteDoc(ref) : setDoc(ref, { postId: post.id, uid: post.uid, displayName: post.displayName, photoURL: post.photoURL ?? null, content: post.content, mediaType: post.mediaType ?? 'none', attachments: post.attachments ?? [], videoUrl: post.videoUrl ?? null, videoPosterUrl: post.videoPosterUrl ?? null, videoCoverUrl: post.videoCoverUrl ?? null, savedAt: new Date().toISOString() });
}
export function normalizePost(data: CreatorPost, id: string): CreatorPost {
  return { ...data, id, likes: Array.isArray(data.likes) ? data.likes : [], attachments: Array.isArray(data.attachments) ? data.attachments : [], commentCount: data.commentCount ?? 0, viewCount: data.viewCount ?? 0, watchTime: data.watchTime ?? 0 };
}
export async function savedFeedPage(profile: UserProfile, cursor: Cursor = null) {
  const { db, auth } = firebase(), uid = auth.currentUser?.uid;
  if (!uid) throw Error('Sign in to see saved moments.');
  const base = query(collection(db, 'users', uid, 'savedPosts'), orderBy('savedAt', 'desc'));
  const snap = await getDocs(cursor ? query(base, startAfter(cursor), limit(20)) : query(base, limit(20)));
  // Re-read original posts. Saved snapshots must never resurrect removed or restricted content.
  const originals = await Promise.all(snap.docs.map(row => getDoc(doc(db, 'creatorFeed', row.id))));
  const candidates = originals.filter(row => row.exists()).map(row => normalizePost(row.data() as CreatorPost, row.id));
  const blocked = await blockedAuthors(uid, candidates.map(post => post.uid));
  return { items: candidates.filter(post => isPublicContent(post, profile.isAdult) && !blocked.has(post.uid) && viewerSees(post, uid, profile.following?.includes(post.uid) ?? false)), cursor: snap.docs.at(-1) ?? null, hasMore: snap.size === 20 };
}
export function subscribeComments(postId: string, callback: (comments: FeedComment[]) => void, error: (error: Error) => void) {
  return onSnapshot(query(collection(firebase().db, 'creatorFeed', postId, 'comments'), orderBy('createdAt', 'desc'), limit(100)), snap => callback(snap.docs.map(row => ({ ...row.data(), id: row.id } as FeedComment))), error);
}
export async function addComment(postId: string, profile: UserProfile, text: string, parentId: string | null, media?: FeedCommentMedia) {
  const { db, auth } = firebase();
  const uid = auth.currentUser?.uid;
  if (!uid || uid !== profile.uid) throw Error('Sign in again to comment.');
  const trimmed = text.trim();
  // The same limits as the website and the Firestore rules: up to 500 characters, or a GIF/sticker alone.
  if ((!trimmed && !media) || trimmed.length > 500) throw Error('Use up to 500 characters.');
  if (media && !(media.kind === 'gif' ? /^https:\/\/media\d*\.tenor\.com\//.test(media.url) : /^https:\/\/res\.cloudinary\.com\//.test(media.url))) throw Error('That attachment can’t be added to a comment.');
  const postRef = doc(db, 'creatorFeed', postId), commentRef = doc(collection(postRef, 'comments'));
  const initial = await getDoc(postRef);
  if (!initial.exists() || (await blockedAuthors(uid, [(initial.data() as CreatorPost).uid])).size) throw Error('This conversation is no longer available.');
  await runTransaction(db, async tx => {
    const post = await tx.get(postRef);
    if (!post.exists() || !isPublicContent(post.data(), profile.isAdult)) throw Error('This conversation is no longer available.');
    if (parentId) {
      const parent = await tx.get(doc(postRef, 'comments', parentId));
      if (!parent.exists() || parent.data().isDeleted || parent.data().parentId) throw Error('This comment can no longer receive replies.');
    }
    const next = normalizePost(post.data() as CreatorPost, post.id), count = next.commentCount + 1;
    tx.set(commentRef, { uid, displayName: profile.displayName, photoURL: profile.photoURL ?? '', isVerified: profile.isVerified ?? false, verifiedType: profile.verifiedType ?? null, isPlatinum: profile.isPlatinum ?? false, isPublisher: profile.isPublisher ?? false, isFounder: profile.isFounder ?? false, isAdmin: profile.isAdmin ?? false, text: trimmed, ...(media ? { media } : {}), parentId, likes: [], createdAt: new Date().toISOString() });
    tx.update(postRef, { commentCount: count });
  });
}
export async function removeComment(postId: string, commentId: string) {
  const { db } = firebase(), postRef = doc(db, 'creatorFeed', postId), commentRef = doc(postRef, 'comments', commentId);
  await runTransaction(db, async tx => {
    const [comment, post] = await Promise.all([tx.get(commentRef), tx.get(postRef)]);
    if (!comment.exists() || comment.data().isDeleted) return;
    tx.update(commentRef, { text: '', isDeleted: true, deletedAt: new Date().toISOString() });
    if (post.exists()) { const value = normalizePost(post.data() as CreatorPost, post.id), count = Math.max(0, value.commentCount - 1); tx.update(postRef, { commentCount: count }); }
  });
}

export function likeComment(postId: string, comment: FeedComment, uid: string) {
  return updateDoc(doc(firebase().db, 'creatorFeed', postId, 'comments', comment.id), { likes: comment.likes?.includes(uid) ? arrayRemove(uid) : arrayUnion(uid) });
}

export function unblockCreator(uid: string, target: string) {
  return deleteDoc(doc(firebase().db, 'users', uid, 'blocked', target));
}
export async function blockedProfiles(ids: string[]) {
  return Promise.all(ids.map(async uid => {
    const snapshot = await getDoc(doc(firebase().db, 'users', uid));
    const value = snapshot.data();
    return { uid, displayName: typeof value?.displayName === 'string' ? value.displayName : 'Unavailable account', handle: typeof value?.handle === 'string' ? value.handle : '', photoURL: typeof value?.photoURL === 'string' ? value.photoURL : '' };
  }));
}
