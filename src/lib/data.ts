import { arrayRemove, arrayUnion, collection, doc, documentId, FieldPath, getDoc, getDocs, getDocsFromServer, limit, onSnapshot, orderBy, query, runTransaction, startAfter, updateDoc, where, type DocumentData, type QueryDocumentSnapshot, type QuerySnapshot } from 'firebase/firestore';
import type { CreatorPost, PublishedChapter, PublishedSeries, ReadingProgressEntry, UserProfile } from '@/shared/webTypes';
import { viewerSees, interleaveFeedAuthors } from '@/shared/feedAlgorithm';
import { firebase } from './firebase';
import { api } from './api';
import { isPublicContent } from './policy';
import { blockedAuthors, normalizePost } from './social';
import { feedRequestContext, recordFeedSignal } from './feedPreferences';

export type Cursor = QueryDocumentSnapshot<DocumentData> | null;
/** Load searchable metadata, never chapter bodies. Rendering can page independently of search. */
export async function fullCatalog(isAdult = false, signal?: AbortSignal) {
  const base = query(collection(firebase().db, 'publishedSeries'), orderBy(documentId()));
  const items: PublishedSeries[] = [];
  let cursor: Cursor = null;
  do {
    signal?.throwIfAborted();
    const page: QuerySnapshot<DocumentData> = await getDocsFromServer(cursor ? query(base, startAfter(cursor), limit(100)) : query(base, limit(100)));
    signal?.throwIfAborted();
    items.push(...page.docs.filter(row => isPublicContent(row.data(), isAdult)).map(row => ({ ...row.data(), id: row.id } as PublishedSeries)));
    cursor = page.docs.at(-1) ?? null;
    if (page.size < 100) break;
  } while (cursor);
  return items;
}
export async function catalog(cursor: Cursor = null, isAdult = false) {
  const base = query(collection(firebase().db, 'publishedSeries'), orderBy('publishedAt', 'desc'));
  const snap = await getDocs(cursor ? query(base, startAfter(cursor), limit(40)) : query(base, limit(40)));
  if (snap.empty && snap.metadata.fromCache) throw Error('Connect to the internet to discover new worlds.');
  return { items: snap.docs.filter(d => isPublicContent(d.data(), isAdult)).map(d => ({ ...d.data(), id: d.id } as PublishedSeries)), cursor: snap.docs.at(-1) ?? null, hasMore: snap.size === 40 };
}
export async function getWork(id: string) {
  const d = await getDoc(doc(firebase().db, 'publishedSeries', id));
  return d.exists() && isPublicContent(d.data(), true) ? { ...d.data(), id: d.id } as PublishedSeries : null;
}
export async function chapters(workId: string, signal?: AbortSignal) {
  const result = await api<{ chapters: PublishedChapter[] }>('/api/chapters/content?workId=' + encodeURIComponent(workId), undefined, false, signal);
  return result.chapters;
}
export function chapterContent(workId: string, chapterId: string, signal?: AbortSignal) {
  return api<{ id: string; content: string; images: string[] }>('/api/chapters/content?workId=' + encodeURIComponent(workId) + '&chapterId=' + encodeURIComponent(chapterId), undefined, false, signal);
}
export function saveToLibrary(uid: string, id: string, saved: boolean) {
  return updateDoc(doc(firebase().db, 'users', uid), { readingList: saved ? arrayRemove(id) : arrayUnion(id) });
}
export async function libraryWorks(ids: string[], isAdult = false) {
  const rows: PublishedSeries[] = [];
  for (let i = 0; i < ids.length; i += 30) {
    const result = await getDocs(query(collection(firebase().db, 'publishedSeries'), where(documentId(), 'in', ids.slice(i, i + 30))));
    rows.push(...result.docs.filter(d => isPublicContent(d.data(), isAdult)).map(d => ({ ...d.data(), id: d.id } as PublishedSeries)));
  }
  return rows.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
}
export function saveProgress(uid: string, workId: string, progress: ReadingProgressEntry) {
  return updateDoc(doc(firebase().db, 'users', uid), new FieldPath('readingProgress', workId), progress);
}
export type FeedMode = 'forYou' | 'following' | 'ai';
/** For You and AI Shorts pages continue by excluding what is already on screen, like the web. */
export type FeedCursor = Cursor | { shown: string[] };
const RANKED_PAGE = 12;

/** For You and AI Shorts are ranked on the server (web app/api/feed/for-you), signed in or out. */
async function rankedFeedPage(profile: UserProfile | null, shown: string[], feed: 'forYou' | 'ai') {
  const { auth } = firebase();
  // The device's interest model rides along (lib/feedPreferences.ts); the server never stores it.
  const context = await feedRequestContext(auth.currentUser?.uid);
  const result = await api<{ posts?: CreatorPost[]; exhausted?: boolean }>('/api/feed/for-you', {
    pageSize: RANKED_PAGE, exclude: shown.slice(-400), ...context, ...(feed === 'ai' ? { feed: 'ai' } : {}),
  }, false);
  const rows = Array.isArray(result.posts) ? result.posts.filter(row => row && typeof row.id === 'string' && typeof row.uid === 'string') : [];
  const blocked = await blockedAuthors(auth.currentUser?.uid, rows.map(row => row.uid));
  const items = rows.map(row => normalizePost(row, row.id)).filter(post => {
    const follows = profile?.following?.includes(post.uid) ?? false;
    return !blocked.has(post.uid) && isPublicContent(post, profile?.isAdult) && viewerSees(post, auth.currentUser?.uid, follows);
  });
  const next = [...shown, ...rows.map(row => row.id)];
  return { items: interleaveFeedAuthors(items), cursor: { shown: next } as FeedCursor, hasMore: result.exhausted !== true && rows.length > 0 };
}

export async function feedPage(profile: UserProfile | null, cursor: FeedCursor = null, mode: FeedMode = 'forYou'): Promise<{ items: CreatorPost[]; cursor: FeedCursor; hasMore: boolean }> {
  if (mode !== 'following') return rankedFeedPage(profile, cursor && 'shown' in cursor ? cursor.shown : [], mode);
  const { db, auth } = firebase();
  if (!profile?.following?.length) return { items: [], cursor: null, hasMore: false };
  const base = query(collection(db, 'creatorFeed'), orderBy('createdAt', 'desc'));
  let next: Cursor = cursor && !('shown' in cursor) ? cursor : null, hasMore = true;
  const items: CreatorPost[] = [];
  // Match the web's reach rules and scan past ineligible candidates without dropping a cursor.
  for (let round = 0; round < 4 && items.length < 12 && hasMore; round++) {
    const snap = await getDocs(next ? query(base, startAfter(next), limit(24)) : query(base, limit(24)));
    if (snap.empty && snap.metadata.fromCache) throw Error('Connect to the internet to refresh your feed.');
    hasMore = snap.size === 24;
    const blocked = await blockedAuthors(auth.currentUser?.uid, snap.docs.map(row => row.data().uid as string));
    if (!snap.size) break;
    for (const d of snap.docs) {
      next = d;
      const raw = d.data() as CreatorPost;
      const post = normalizePost(raw, d.id);
      const follows = profile.following.includes(post.uid);
      if (!blocked.has(post.uid) && follows && isPublicContent(raw, profile.isAdult) && viewerSees(post, auth.currentUser?.uid, follows)) items.push(post);
      if (items.length >= 12) { hasMore = true; break; }
    }
  }
  return { items: interleaveFeedAuthors(items), cursor: next, hasMore };
}
export async function toggleLike(uid: string, post: CreatorPost) {
  const { db, auth } = firebase();
  if (auth.currentUser?.uid !== uid) throw Error('Sign in again to like this moment.');
  const desired = !post.likes.includes(uid), ref = doc(db, 'creatorFeed', post.id);
  await runTransaction(db, async tx => {
    const snapshot = await tx.get(ref);
    if (!snapshot.exists()) throw Error('This moment is no longer available.');
    const current = normalizePost(snapshot.data() as CreatorPost, snapshot.id);
    const likes = desired ? [...new Set([...current.likes, uid])] : current.likes.filter(person => person !== uid);
    // Only the like changes: ranking fields are server-owned (Firestore rules reject anything else).
    tx.update(ref, { likes });
  });
  if (desired) recordFeedSignal(uid, post, 'like');
}
export function subscribeSaved(uid: string, callback: (ids: Set<string>) => void, error: (error: Error) => void) {
  return onSnapshot(collection(firebase().db, 'users', uid, 'savedPosts'), s => callback(new Set(s.docs.map(d => d.id))), error);
}

export async function publishedByCreator(uid: string, isAdult = false) {
  const snap = await getDocs(query(collection(firebase().db, 'publishedSeries'), where('authorId', '==', uid), limit(40)));
  return snap.docs.filter(row => isPublicContent(row.data(), isAdult)).map(row => ({ ...row.data(), id: row.id } as PublishedSeries)).sort((a, b) => (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0));
}

/** The newest posts as they are published, for the feed's "new posts" button (web FeedClient). */
export function subscribeLatestPosts(callback: (posts: CreatorPost[]) => void, error: (error: Error) => void, size = 10) {
  return onSnapshot(query(collection(firebase().db, 'creatorFeed'), orderBy('createdAt', 'desc'), limit(size)), snapshot => {
    callback(snapshot.docs.map(row => normalizePost(row.data() as CreatorPost, row.id)));
  }, error);
}
export function subscribePost(id: string, callback: (post: CreatorPost | null) => void, error: (error: Error) => void) {
  return onSnapshot(doc(firebase().db, 'creatorFeed', id), snapshot => {
    if (!snapshot.exists() && snapshot.metadata.fromCache) return;
    callback(snapshot.exists() ? normalizePost(snapshot.data() as CreatorPost, snapshot.id) : null);
  }, error);
}
