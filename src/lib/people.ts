import {
  collection,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  updateDoc,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { firebase } from './firebase';
import type { UserProfile } from '@/shared/webTypes';

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const snap = await getDoc(doc(firebase().db, 'users', uid));
  return snap.exists()
    ? ({ ...snap.data(), uid: snap.id } as UserProfile)
    : null;
}
export async function updateLastActive(uid: string) {
  await updateDoc(doc(firebase().db, 'users', uid), {
    lastActiveAt: new Date().toISOString(),
  });
}
/** Complete, paged directory. A render limit must never silently become a search limit. */
export async function getAllUsers(): Promise<UserProfile[]> {
  const all: UserProfile[] = [];
  let cursor: QueryDocumentSnapshot | undefined;
  for (;;) {
    const base = query(
      collection(firebase().db, 'users'),
      orderBy(documentId()),
      limit(100),
    );
    const page = await getDocs(cursor ? query(base, startAfter(cursor)) : base);
    all.push(
      ...page.docs.map(
        (row) => ({ ...row.data(), uid: row.id }) as UserProfile,
      ),
    );
    if (page.size < 100) return all;
    cursor = page.docs.at(-1);
  }
}
export async function searchUsers(term: string) {
  const needle = term.trim().toLocaleLowerCase().replace(/^@/, '');
  if (!needle) return [];
  return (await getAllUsers()).filter(
    (user) =>
      !user.isBanned &&
      (user.handle?.toLocaleLowerCase().includes(needle) ||
        user.displayName?.toLocaleLowerCase().includes(needle)),
  );
}
export async function assertCanMessage(uid: string, recipients: string[]) {
  if (firebase().auth.currentUser?.uid !== uid)
    throw Error('Sign in again to send messages.');
  const [own, targets] = await Promise.all([
    getUserProfile(uid),
    Promise.all(recipients.map(async target => {
      const [person, blocked, inverse] = await Promise.all([
        getUserProfile(target),
        getDoc(doc(firebase().db, 'users', uid, 'blocked', target)),
        getDoc(doc(firebase().db, 'users', target, 'blocked', uid)),
      ]);
      return { person, blocked: blocked.exists() || inverse.exists() };
    })),
  ]);
  if (!own || own.isBanned || Date.parse(own.suspendedUntil ?? '') > Date.now())
    throw Error('This account cannot send messages right now.');
  if (targets.some(target => target.blocked)) throw Error('You can’t message this account.');
  if (targets.some(target => !target.person || target.person.isBanned)) throw Error('This account is unavailable.');
}
