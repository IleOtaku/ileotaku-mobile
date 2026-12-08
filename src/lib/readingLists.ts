import { addDoc, arrayRemove, arrayUnion, collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, orderBy, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { firebase } from './firebase';
import type { Collection, PublishedSeries } from '@/shared/webTypes';

/**
 * Reading lists: the website's collections/{id} documents (lib/collections.ts), one per named list
 * of works, owned by one person and optionally public. Same fields and rules as the website.
 */
const COLLECTIONS = 'collections';
const db = () => firebase().db;
const now = () => new Date().toISOString();

export function cleanListName(name: string) { return name.replace(/\s+/g, ' ').trim().slice(0, 80); }

export async function myLists(uid: string): Promise<Collection[]> {
  const snap = await getDocs(query(collection(db(), COLLECTIONS), where('uid', '==', uid), orderBy('updatedAt', 'desc')));
  return snap.docs.map(d => ({ ...d.data(), id: d.id }) as Collection);
}
export async function publicLists(uid: string): Promise<Collection[]> {
  const snap = await getDocs(query(collection(db(), COLLECTIONS), where('uid', '==', uid), where('isPublic', '==', true), orderBy('updatedAt', 'desc')));
  return snap.docs.map(d => ({ ...d.data(), id: d.id }) as Collection);
}
export async function getList(id: string): Promise<Collection | null> {
  const snap = await getDoc(doc(db(), COLLECTIONS, id)).catch(() => null);
  return snap?.exists() ? ({ ...snap.data(), id: snap.id } as Collection) : null;
}
export async function createList(uid: string, name: string, description = '', isPublic = false) {
  const clean = cleanListName(name);
  if (clean.length < 1) throw new Error('Give the list a name.');
  const at = now();
  const ref = await addDoc(collection(db(), COLLECTIONS), { uid, name: clean, ...(description.trim() ? { description: description.trim().slice(0, 300) } : {}), workIds: [], isPublic, createdAt: at, updatedAt: at });
  return ref.id;
}
export function updateList(id: string, changes: { name?: string; description?: string; isPublic?: boolean }) {
  return updateDoc(doc(db(), COLLECTIONS, id), {
    ...(changes.name !== undefined ? { name: cleanListName(changes.name) } : {}),
    ...(changes.description !== undefined ? { description: changes.description.trim().slice(0, 300) } : {}),
    ...(changes.isPublic !== undefined ? { isPublic: changes.isPublic } : {}),
    updatedAt: now(),
  });
}
export function addToList(id: string, workId: string) { return updateDoc(doc(db(), COLLECTIONS, id), { workIds: arrayUnion(workId), updatedAt: now() }); }
export function removeFromList(id: string, workId: string) { return updateDoc(doc(db(), COLLECTIONS, id), { workIds: arrayRemove(workId), updatedAt: now() }); }
export function deleteList(id: string) { return deleteDoc(doc(db(), COLLECTIONS, id)); }

export async function isFollowingList(id: string, uid: string) { return (await getDoc(doc(db(), COLLECTIONS, id, 'followers', uid)).catch(() => null))?.exists() ?? false; }
export function setFollowingList(id: string, uid: string, follow: boolean) {
  const ref = doc(db(), COLLECTIONS, id, 'followers', uid);
  return follow ? setDoc(ref, { uid, followedAt: now() }) : deleteDoc(ref);
}
export function subscribeListFollowers(id: string, callback: (count: number) => void) {
  return onSnapshot(collection(db(), COLLECTIONS, id, 'followers'), s => callback(s.size), () => callback(0));
}

/** The works in a list, in the list's order, skipping any that were removed or aren't public. */
export async function listWorks(list: Pick<Collection, 'workIds'>): Promise<PublishedSeries[]> {
  const rows = await Promise.all(list.workIds.slice(0, 100).map(id => getDoc(doc(db(), 'publishedSeries', id)).then(s => s.exists() ? ({ ...s.data(), id: s.id } as PublishedSeries) : null).catch(() => null)));
  return rows.filter((w): w is PublishedSeries => w !== null);
}
/** The work whose cover stands for the list. */
export function coverWorkId(list: Pick<Collection, 'workIds' | 'coverWorkId'>) {
  return list.coverWorkId && list.workIds.includes(list.coverWorkId) ? list.coverWorkId : list.workIds[0];
}
