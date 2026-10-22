import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
} from 'firebase/firestore';
import { firebase } from './firebase';
import type { StickerItem, StickerPack } from '@/shared/webTypes';
export async function availableStickers(uid: string) {
  const { db } = firebase();
  const [store, owned] = await Promise.all([
    getDocs(collection(db, 'stickerPacks')),
    getDocs(collection(db, 'users', uid, 'stickerPacks')),
  ]);
  const ids = new Set(owned.docs.map((row) => row.id));
  const packs = store.docs
    .map((row) => ({ ...row.data(), id: row.id }) as StickerPack)
    .filter(
      (pack) =>
        (pack.isOfficial || pack.status === 'approved') &&
        (pack.price === 0 || ids.has(pack.id)),
    );
  return Promise.all(
    packs.map(async (pack) => {
      const snapshot = await getDocs(
        query(
          collection(db, 'stickerPacks', pack.id, 'stickers'),
          orderBy('order', 'asc'),
        ),
      );
      return {
        pack,
        stickers: snapshot.docs.map(
          (row) => ({ ...row.data(), id: row.id }) as StickerItem,
        ),
      };
    }),
  );
}
export async function saveSticker(uid: string, url: string) {
  const id = encodeURIComponent(url).slice(0, 1400),
    ref = doc(firebase().db, 'users', uid, 'savedStickers', id);
  if ((await getDoc(ref)).exists()) return;
  const { setDoc } = await import('firebase/firestore');
  await setDoc(ref, { url, savedAt: new Date().toISOString() });
}

export async function stickerStore(uid?: string) {
  const { db } = firebase();
  const [store, owned] = await Promise.all([getDocs(collection(db, 'stickerPacks')), uid ? getDocs(collection(db, 'users', uid, 'stickerPacks')) : Promise.resolve(null)]);
  const ids = new Set(owned?.docs.map(row => row.id) ?? []);
  return store.docs.map(row => ({ ...row.data(), id: row.id }) as StickerPack).filter(pack => pack.isOfficial || pack.status === 'approved').map(pack => ({ pack, owned: ids.has(pack.id) }));
}
export async function addStickerPack(uid: string, packId: string) {
  const { auth, db } = firebase();
  if (auth.currentUser?.uid !== uid) throw Error('Sign in again to add this pack.');
  const { runTransaction } = await import('firebase/firestore');
  const packRef = doc(db, 'stickerPacks', packId), owned = doc(db, 'users', uid, 'stickerPacks', packId);
  const snap = await getDoc(packRef), pack = snap.data() as StickerPack | undefined;
  if (!pack || (!pack.isOfficial && pack.status !== 'approved')) throw Error('This pack is unavailable.');
  if (pack.price > 0) {
    const { requireDirectCommerce } = await import('./distribution'); requireDirectCommerce();
    const { api } = await import('./api');
    const result = await api<{ success: boolean; message?: string }>('/api/coins/store', { item: 'sticker_pack', packId });
    if (!result.success) throw Error(result.message || 'The purchase was not confirmed.');
  } else await runTransaction(db, async tx => {
    const [current, already] = await Promise.all([tx.get(packRef), tx.get(owned)]);
    if (auth.currentUser?.uid !== uid) throw Error('Your account changed.');
    if (!current.exists() || current.data().price !== 0 || (!current.data().isOfficial && current.data().status !== 'approved')) throw Error('The pack changed. Refresh the store.');
    if (already.exists()) return;
    tx.set(owned, { addedAt: new Date().toISOString() });
    tx.update(packRef, { downloads: (current.data().downloads ?? 0) + 1 });
  });
}
export async function savedStickers(uid: string) {
  const { limit } = await import('firebase/firestore');
  const rows = await getDocs(query(collection(firebase().db, 'users', uid, 'savedStickers'), orderBy('savedAt', 'desc'), limit(24)));
  return rows.docs.map(row => ({ id: row.id, url: row.data().url as string }));
}
export async function myStickerPacks(uid: string) {
  const { where } = await import('firebase/firestore');
  const rows = await getDocs(query(collection(firebase().db, 'stickerPacks'), where('creatorUid', '==', uid)));
  return rows.docs.map(row => ({ ...row.data(), id: row.id }) as StickerPack);
}
export async function submitStickerPack(uid: string, name: string, description: string, price: number, urls: string[]) {
  const { auth, db } = firebase();
  if (auth.currentUser?.uid !== uid) throw Error('Sign in again.');
  const { hasPlatinum } = await import('./accountPreferences');
  const { safeMediaUrl } = await import('./policy');
  const profile = (await getDoc(doc(db, 'users', uid))).data();
  if (!hasPlatinum(profile)) throw Error('Creating sticker packs is included with Platinum.');
  if (!name.trim() || name.length > 60 || description.length > 500 || !Number.isInteger(price) || price < 0 || price > 10000 || !urls.length || urls.length > 24 || urls.some(url => !safeMediaUrl(url))) throw Error('Add a name, a valid coin price and 1–24 sticker images.');
  const { setDoc, writeBatch, deleteDoc } = await import('firebase/firestore');
  const ref = doc(collection(db, 'stickerPacks'));
  if (auth.currentUser?.uid !== uid) throw Error('Your account changed.');
  await setDoc(ref, { name: name.trim(), description: description.trim(), price, artist: profile!.displayName, creatorName: profile!.displayName, creatorUid: uid, coverStickerUrl: urls[0], previewUrls: urls.slice(0, 3), stickerCount: urls.length, isOfficial: false, downloads: 0, status: 'pending', createdAt: new Date().toISOString() });
  try {
    const batch = writeBatch(db);
    urls.forEach((url, index) => batch.set(doc(ref, 'stickers', String(index)), { url, keywords: [], order: index }));
    await batch.commit();
  } catch (error) { await deleteDoc(ref).catch(() => {}); throw error; }
  return ref.id;
}
