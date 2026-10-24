import { collection, doc, documentId, getDoc, getDocs, query, where } from 'firebase/firestore';
import type { ReadingActivity, UserProfile } from '@/shared/webTypes';
import { firebase } from './firebase';
import { blockedAuthors, creatorProfile } from './social';
import { hasPlatinum } from './accountPreferences';
import { isPublicContent } from './policy';

export function activityVisible(person: UserProfile, viewer: string) {
  if (person.isBanned || person.showReadingActivity === false) return false;
  const visibility = hasPlatinum(person) ? person.readingActivityVisibility || 'everyone' : 'everyone';
  return visibility === 'everyone' || (visibility === 'followers' && !!person.followers?.includes(viewer));
}
export async function profilePeople(uid: string, kind: 'followers' | 'following', cursor: string | null) {
  const viewer = firebase().auth.currentUser?.uid;
  const { profile } = await creatorProfile(uid, viewer);
  if (!profile) throw Error('This profile is unavailable.');
  const ids = [...new Set(profile[kind] || [])], offset = cursor ? Math.max(0, ids.indexOf(cursor) + 1) : 0, selected = ids.slice(offset, offset + 30);
  if (!selected.length) return { items: [], cursor: null, hasMore: false };
  const [people, blocked] = await Promise.all([
    getDocs(query(collection(firebase().db, 'users'), where(documentId(), 'in', selected))), blockedAuthors(viewer, selected),
  ]);
  const items = people.docs.filter(row => !row.data().isDeleted && !row.data().isBanned && !blocked.has(row.id)).map(row => ({ ...row.data(), uid: row.id, id: row.id } as UserProfile & { id: string }));
  return { items: items.sort((a, b) => selected.indexOf(a.uid) - selected.indexOf(b.uid)), cursor: selected.at(-1)!, hasMore: offset + selected.length < ids.length };
}
export async function followingReaders(profile: UserProfile) {
  const uid = profile.uid, ids = [...new Set(profile.following || [])].slice(0, 30);
  if (firebase().auth.currentUser?.uid !== uid) throw Error('Sign in again to see your reading circle.');
  if (!ids.length) return [];
  const [people, blocked] = await Promise.all([getDocs(query(collection(firebase().db, 'users'), where(documentId(), 'in', ids))), blockedAuthors(uid, ids)]);
  const rows = await Promise.all(people.docs.filter(row => !row.data().isDeleted && !blocked.has(row.id)).map(async row => {
    const person = { ...row.data(), uid: row.id } as UserProfile;
    if (!activityVisible(person, uid)) return null;
    const snapshot = await getDoc(doc(firebase().db, 'users', row.id, 'readingActivity', 'current'));
    const activity = snapshot.data() as ReadingActivity | undefined;
    if (!activity?.isReading || !activity.seriesId) return null;
    const work = await getDoc(doc(firebase().db, 'publishedSeries', activity.seriesId));
    if (!work.exists() || !isPublicContent(work.data(), profile.isAdult)) return null;
    return { id: row.id, person, activity };
  }));
  if (firebase().auth.currentUser?.uid !== uid) throw Error('Your account changed.');
  return rows.filter(row => row !== null).sort((a, b) => b.activity.lastUpdatedAt.localeCompare(a.activity.lastUpdatedAt));
}
