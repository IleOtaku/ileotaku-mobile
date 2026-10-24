import { addDoc, arrayRemove, arrayUnion, collection, deleteDoc, doc, getDoc, getDocs, limit, orderBy, query, runTransaction, setDoc, updateDoc, where } from 'firebase/firestore';
import type { SeriesComment, SeriesRating, UserProfile } from '@/shared/webTypes';
import { firebase } from './firebase';
function own(uid: string) { if (firebase().auth.currentUser?.uid !== uid) throw Error('Sign in again to continue.'); }
const comments = (id: string, chapterId?: string) => chapterId ? collection(firebase().db, 'series', id, 'chapters', chapterId, 'comments') : collection(firebase().db, 'series', id, 'comments');
const ratings = (id: string) => collection(firebase().db, 'series', id, 'ratings');
export async function workCommunity(id: string, uid?: string, chapterId?: string) {
  const [discussion, reviews, history] = await Promise.all([
    getDocs(query(comments(id, chapterId), orderBy('createdAt', 'desc'), limit(100))), getDocs(ratings(id)),
    uid ? getDocs(query(collection(firebase().db, 'users', uid, 'history'), where('mangaId', '==', id), limit(3))) : Promise.resolve(null),
  ]);
  return { comments: discussion.docs.map(row => ({ ...row.data(), id: row.id }) as SeriesComment), ratings: reviews.docs.map(row => ({ ...row.data(), userId: row.id }) as SeriesRating), canRate: (history?.size ?? 0) >= 3 };
}
async function rollup(id: string) {
  const rows = await getDocs(ratings(id)), ratingCount = rows.size, averageRating = ratingCount ? rows.docs.reduce((sum, row) => sum + Number(row.data().rating || 0), 0) / ratingCount : 0;
  await setDoc(doc(firebase().db, 'series', id), { ratingCount, averageRating }, { merge: true });
  await updateDoc(doc(firebase().db, 'publishedSeries', id), { ratingCount, averageRating }).catch(() => {});
}
export async function saveReview(id: string, profile: UserProfile, rating: number, title: string, review: string, isSpoiler: boolean) {
  own(profile.uid);
  if (!Number.isFinite(rating) || rating < .5 || rating > 5 || !Number.isInteger(rating * 2) || title.length > 80 || review.length > 3000) throw Error('Choose 0.5–5 stars and keep your review within 3,000 characters.');
  const history = await getDocs(query(collection(firebase().db, 'users', profile.uid, 'history'), where('mangaId', '==', id), limit(3)));
  if (history.size < 3) throw Error('Read at least three chapters before rating this title.');
  own(profile.uid);
  await setDoc(doc(ratings(id), profile.uid), { userId: profile.uid, rating, title: title.trim(), review: review.trim(), isSpoiler, displayName: profile.displayName, photoURL: profile.photoURL || '', isVerified: !!profile.isVerified, verifiedType: profile.verifiedType || null, createdAt: new Date().toISOString() }, { merge: true });
  await rollup(id);
}
export async function removeReview(id: string, uid: string) { own(uid); await deleteDoc(doc(ratings(id), uid)); await rollup(id); }
export async function helpfulReview(id: string, reviewer: string, uid: string) {
  own(uid); if (reviewer === uid) throw Error('Choose another reader’s review.');
  const ref = doc(ratings(id), reviewer);
  await runTransaction(firebase().db, async tx => {
    const row = await tx.get(ref); own(uid); if (!row.exists()) return;
    const previous = (row.data().helpfulBy ?? []) as string[], helpfulBy = previous.includes(uid) ? previous.filter(value => value !== uid) : [...previous, uid];
    tx.update(ref, { helpfulBy, helpfulCount: helpfulBy.length });
  });
}
export async function postWorkComment(id: string, profile: UserProfile, text: string, isSpoiler: boolean, parentId?: string, chapterId?: string) {
  own(profile.uid); if (!text.trim() || text.length > 3000) throw Error('Write a comment up to 3,000 characters.');
  if (parentId && !(await getDoc(doc(comments(id, chapterId), parentId))).exists()) throw Error('That comment is unavailable.');
  own(profile.uid);
  await addDoc(comments(id, chapterId), { userId: profile.uid, userName: profile.displayName, userPhotoURL: profile.photoURL || '', isVerified: !!profile.isVerified, isPlatinum: !!profile.isPlatinum, verifiedType: profile.verifiedType || null, text: text.trim(), isSpoiler, ...(parentId ? { parentId } : {}), likes: [], createdAt: new Date().toISOString() });
}
export async function changeWorkComment(id: string, commentId: string, uid: string, text: string | null, chapterId?: string) {
  own(uid); const ref = doc(comments(id, chapterId), commentId);
  if (text !== null && (!text.trim() || text.length > 3000)) throw Error('Write a comment up to 3,000 characters.');
  await runTransaction(firebase().db, async tx => { const row = await tx.get(ref); own(uid); if (!row.exists() || row.data().userId !== uid) throw Error('Only the author can edit this comment.'); tx.update(ref, text === null ? { text: 'Comment deleted', isDeleted: true, deletedAt: new Date().toISOString() } : { text: text.trim(), isEdited: true, editedAt: new Date().toISOString() }); });
}
export async function likeWorkComment(id: string, comment: SeriesComment, uid: string, chapterId?: string) { own(uid); await updateDoc(doc(comments(id, chapterId), comment.id), { likes: comment.likes?.includes(uid) ? arrayRemove(uid) : arrayUnion(uid) }); }
