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
