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

/** Every pack in the store (official, or a creator's once approved), and which ones you've added. */
export async function stickerStore(uid?: string) {
  const { db } = firebase();
  const [store, owned] = await Promise.all([
    getDocs(collection(db, 'stickerPacks')),
    uid ? getDocs(collection(db, 'users', uid, 'stickerPacks')) : Promise.resolve(null),
  ]);
  const packs = store.docs
    .map((row) => ({ ...row.data(), id: row.id }) as StickerPack)
    .filter((pack) => pack.isOfficial || pack.status === 'approved')
    .sort((a, b) => Number(b.isOfficial) - Number(a.isOfficial) || (b.downloads ?? 0) - (a.downloads ?? 0));
  return { packs, owned: new Set(owned?.docs.map((row) => row.id) ?? []) };
}
export async function packStickers(packId: string) {
  const snapshot = await getDocs(query(collection(firebase().db, 'stickerPacks', packId, 'stickers'), orderBy('order', 'asc')));
  return snapshot.docs.map((row) => ({ ...row.data(), id: row.id }) as StickerItem);
}
/** Mirrors the web's lib/catalog.ts: stickers are free for now. Keep the two in step. */
export const STICKERS_FREE = true;
export const stickerPackPrice = (pack: { price?: number }) => STICKERS_FREE ? 0 : typeof pack.price === 'number' && pack.price > 0 ? pack.price : 0;
/** Adds a pack through the server, which checks the real price (nothing while stickers are free). */
export async function addStickerPack(packId: string) {
  const { api } = await import('./api');
  const result = await api<{ success: boolean; message?: string }>('/api/coins/store', { item: 'sticker_pack', packId });
  if (!result.success) throw new Error(result.message || 'Couldn’t add this pack.');
}
