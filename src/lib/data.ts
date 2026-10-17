import { arrayRemove, arrayUnion, collection, doc, documentId, FieldPath, getDoc, getDocs, limit, onSnapshot, orderBy, query, startAfter, updateDoc, where, type DocumentData, type QueryDocumentSnapshot } from 'firebase/firestore';
import type { CreatorPost, PublishedChapter, PublishedSeries, ReadingProgressEntry, UserProfile } from '@/shared/webTypes';
import { viewerSees, interleaveFeedAuthors } from '@/shared/feedAlgorithm';
import { calculateForYouScore } from '@/shared/forYouScore';
import { firebase } from './firebase';
import { api } from './api';
import { isPublicContent } from './policy';

export type Cursor = QueryDocumentSnapshot<DocumentData> | null;
export async function catalog(cursor: Cursor = null, isAdult = false) {
  const base = query(collection(firebase().db, 'publishedSeries'), orderBy('publishedAt', 'desc'));
  const snap = await getDocs(cursor ? query(base, startAfter(cursor), limit(40)) : query(base, limit(40)));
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
export async function feedPage(profile: UserProfile | null, cursor: Cursor = null) {
  const { db, auth } = firebase();
  const base = query(collection(db, 'creatorFeed'), where('forYouEligible', '==', true), orderBy('forYouScore', 'desc'));
  let next = cursor, hasMore = true;
  const items: CreatorPost[] = [];
  // Match the web's reach rules and scan past ineligible candidates without dropping a cursor.
  for (let round = 0; round < 4 && items.length < 12 && hasMore; round++) {
    const snap = await getDocs(next ? query(base, startAfter(next), limit(24)) : query(base, limit(24)));
    hasMore = snap.size === 24;
    if (!snap.size) break;
    for (const d of snap.docs) {
      next = d;
      const raw = d.data() as CreatorPost;
      const post: CreatorPost = { ...raw, id: d.id, likes: Array.isArray(raw.likes) ? raw.likes : [], attachments: Array.isArray(raw.attachments) ? raw.attachments : [], commentCount: raw.commentCount ?? 0, viewCount: raw.viewCount ?? 0, watchTime: raw.watchTime ?? 0 };
      if (isPublicContent(raw, profile?.isAdult) && viewerSees(post, auth.currentUser?.uid, profile?.following?.includes(post.uid) ?? false)) items.push(post);
      if (items.length >= 12) { hasMore = true; break; }
    }
  }
  return { items: interleaveFeedAuthors(items), cursor: next, hasMore };
}
export async function toggleLike(uid: string, post: CreatorPost) {
  const liked = post.likes.includes(uid);
  const likes = liked ? post.likes.filter(id => id !== uid) : [...post.likes, uid];
  await updateDoc(doc(firebase().db, 'creatorFeed', post.id), { likes: liked ? arrayRemove(uid) : arrayUnion(uid), forYouScore: calculateForYouScore({ ...post, likes }) });
}
export function subscribeSaved(uid: string, callback: (ids: Set<string>) => void, error: (error: Error) => void) {
  return onSnapshot(collection(firebase().db, 'users', uid, 'savedPosts'), s => callback(new Set(s.docs.map(d => d.id))), error);
}
