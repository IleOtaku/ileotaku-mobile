import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, query, runTransaction, setDoc, where } from 'firebase/firestore';
import type { Collection } from '@/shared/webTypes';
import { firebase } from './firebase';

function owner(uid: string) { if (firebase().auth.currentUser?.uid !== uid) throw Error('Your account changed. Sign in again.'); }
function collectionRef(id: string) { if (!id || id.includes('/') || id.length > 160) throw Error('Invalid collection.'); return doc(firebase().db, 'collections', id); }
export function collectionDetails(name: string, description: string, isPublic: boolean) {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 80 || description.trim().length > 300) throw Error('Use a name up to 80 characters and a description up to 300.');
  return { name: trimmed, description: description.trim(), isPublic };
}
export async function myCollections(uid: string) {
  owner(uid);
  // No compound index required; preserve the web's shared document format.
  const snapshot = await getDocs(query(collection(firebase().db, 'collections'), where('uid', '==', uid)));
  owner(uid);
  return snapshot.docs.map(row => ({ ...row.data(), id: row.id }) as Collection).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
export async function publicCollections(uid: string) {
  const snapshot = await getDocs(query(collection(firebase().db, 'collections'), where('uid', '==', uid), where('isPublic', '==', true)));
  return snapshot.docs.map(row => ({ ...row.data(), id: row.id }) as Collection).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
export async function getCollection(id: string) {
  const uid = firebase().auth.currentUser?.uid;
  const row = await getDoc(collectionRef(id));
  if (firebase().auth.currentUser?.uid !== uid) throw Error('Your account changed. Reopen the collection.');
  if (!row.exists()) return null;
  const result = { ...row.data(), id: row.id } as Collection;
  return result.isPublic || result.uid === uid ? result : null;
}
export async function createCollection(uid: string, name: string, description: string, isPublic: boolean) {
  owner(uid); const details = collectionDetails(name, description, isPublic), now = new Date().toISOString();
  const result = await addDoc(collection(firebase().db, 'collections'), { ...details, uid, workIds: [], createdAt: now, updatedAt: now });
  return result.id;
}
export async function changeCollection(uid: string, id: string, change: (current: Collection) => Partial<Collection> | null) {
  owner(uid); const ref = collectionRef(id);
  await runTransaction(firebase().db, async tx => {
    const row = await tx.get(ref); owner(uid);
    if (!row.exists() || row.data().uid !== uid) throw Error('Only the owner can change this collection.');
    const patch = change({ ...row.data(), id } as Collection);
    if (patch) tx.update(ref, { ...patch, updatedAt: new Date().toISOString() }); else tx.delete(ref);
  });
}
export function addCollectionWork(uid: string, id: string, workId: string) {
  return changeCollection(uid, id, current => {
    if (current.workIds.includes(workId)) return {};
    if (current.workIds.length >= 500) throw Error('This collection is full. Start another list.');
    return { workIds: [...current.workIds, workId] };
  });
}
export function moveCollectionWork(uid: string, id: string, workId: string, direction: -1 | 1) {
  return changeCollection(uid, id, current => {
    const workIds = [...current.workIds], index = workIds.indexOf(workId), next = index + direction;
    if (index < 0 || next < 0 || next >= workIds.length) return {};
    [workIds[index], workIds[next]] = [workIds[next]!, workIds[index]!];
    return { workIds };
  });
}
export async function collectionFollowed(uid: string, id: string) { owner(uid); const row = await getDoc(doc(collectionRef(id), 'followers', uid)); owner(uid); return row.exists(); }
export async function followCollection(uid: string, id: string, followed: boolean) {
  owner(uid); const current = await getCollection(id); owner(uid);
  if (!current?.isPublic || current.uid === uid) throw Error('Choose another reader’s public collection to follow.');
  const ref = doc(collectionRef(id), 'followers', uid);
  if (followed) await deleteDoc(ref); else await setDoc(ref, { uid, followedAt: new Date().toISOString() });
}
