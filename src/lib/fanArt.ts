import { collection, doc, getDocs, query, runTransaction, where } from 'firebase/firestore';
import type { CreatorPost, UserProfile } from '@/shared/webTypes';
import { firebase } from './firebase';
import { blockedAuthors, normalizePost } from './social';
import { isPublicContent } from './policy';
export async function seriesFanArt(id: string, profile: UserProfile | null) {
  const rows = await getDocs(query(collection(firebase().db, 'creatorFeed'), where('taggedSeriesId', '==', id), where('type', '==', 'fanart')));
  const blocked = await blockedAuthors(profile?.uid, rows.docs.map(row => row.data().uid));
  return rows.docs.filter(row => isPublicContent(row.data(), profile?.isAdult) && !blocked.has(row.data().uid)).map(row => normalizePost(row.data() as CreatorPost, row.id))
    .sort((a, b) => Number(!!b.isFeaturedFanArt) - Number(!!a.isFeaturedFanArt) || b.createdAt.localeCompare(a.createdAt));
}
export async function featureFanArt(uid: string, workId: string, postId: string, featured: boolean) {
  const { db, auth } = firebase();
  if (auth.currentUser?.uid !== uid) throw Error('Sign in again.');
  await runTransaction(db, async tx => {
    const ref = doc(db, 'creatorFeed', postId);
    const [work, post] = await Promise.all([tx.get(doc(db, 'publishedSeries', workId)), tx.get(ref)]);
    if (auth.currentUser?.uid !== uid || !work.exists() || work.data().authorId !== uid || !post.exists() || post.data().taggedSeriesId !== workId || post.data().type !== 'fanart' || post.data().isDraft) throw Error('Only this story’s creator can feature its fan art.');
    tx.update(ref, { isFeaturedFanArt: featured });
  });
}
