import { doc, getDoc } from 'firebase/firestore';
import { firebase } from './firebase';
import { api } from './api';

/** Whether this account already reposted the post (creatorFeed/{postId}/reposts/{uid}, public). */
export async function hasReposted(postId: string, uid: string) {
  return (await getDoc(doc(firebase().db, 'creatorFeed', postId, 'reposts', uid))).exists();
}

/** Repost into your followers' feeds, or undo. The server keeps the count and notifies the author. */
export async function setRepost(postId: string, repost: boolean) {
  return api<{ success: boolean; reposted: boolean; changed: boolean }>('/api/feed/repost', { postId, repost });
}
