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

export const MAX_PACK_STICKERS = 24;
export const MAX_STICKER_BYTES = 1024 * 1024;

/** Packs you've added, each with its stickers (users/{uid}/stickerPacks). */
export async function ownedStickerPacks(uid: string) {
  const { db } = firebase();
  const owned = await getDocs(collection(db, 'users', uid, 'stickerPacks'));
  const rows = await Promise.all(owned.docs.map(async (row) => {
    const [pack, stickers] = await Promise.all([getDoc(doc(db, 'stickerPacks', row.id)), packStickers(row.id).catch(() => [] as StickerItem[])]);
    return pack.exists() ? { pack: { ...pack.data(), id: pack.id } as StickerPack, stickers } : null;
  }));
  return rows.filter((row): row is { pack: StickerPack; stickers: StickerItem[] } => row !== null);
}

/** Takes a pack out of your collection. The pack itself stays in the store. */
export async function removeStickerPack(uid: string, packId: string) {
  const { deleteDoc } = await import('firebase/firestore');
  await deleteDoc(doc(firebase().db, 'users', uid, 'stickerPacks', packId));
}

/** Sticker packs you made, whatever their review status. */
export async function myStickerPacks(uid: string) {
  const { where } = await import('firebase/firestore');
  const snap = await getDocs(query(collection(firebase().db, 'stickerPacks'), where('creatorUid', '==', uid)));
  return snap.docs.map((row) => ({ ...row.data(), id: row.id }) as StickerPack)
    .sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')));
}

/** Why a picked sticker can't be used, or null when it's fine. Same limits as the website. */
export function stickerFileProblem(file: { mimeType?: string | null; fileSize?: number | null; uri: string }) {
  const png = file.mimeType === 'image/png' || (!file.mimeType && /\.png(\?|$)/i.test(file.uri));
  if (!png) return 'Stickers must be PNG files, so their backgrounds stay see-through.';
  if (typeof file.fileSize === 'number' && file.fileSize > MAX_STICKER_BYTES) return 'Each sticker must be under 1 MB.';
  return null;
}

/** Sends a pack of already-uploaded stickers for review, as the website does. */
export async function submitStickerPack(uid: string, creatorName: string, input: { name: string; description: string; stickerUrls: string[] }) {
  const name = input.name.trim(), urls = input.stickerUrls.filter(url => /^https:\/\//.test(url));
  if (name.length < 2) throw new Error('Give your pack a name.');
  if (urls.length === 0) throw new Error('Add at least one sticker.');
  if (urls.length > MAX_PACK_STICKERS) throw new Error(`A pack can have at most ${MAX_PACK_STICKERS} stickers.`);
  const { addDoc } = await import('firebase/firestore');
  const { db } = firebase();
  const ref = await addDoc(collection(db, 'stickerPacks'), {
    name, description: input.description.trim(), artist: creatorName, coverStickerUrl: urls[0], previewUrls: urls.slice(0, 3),
    stickerCount: urls.length, price: 0, isOfficial: false, downloads: 0, creatorUid: uid, creatorName, status: 'pending', createdAt: new Date().toISOString(),
  });
  await Promise.all(urls.map((url, order) => addDoc(collection(db, 'stickerPacks', ref.id, 'stickers'), { url, keywords: [], order })));
  return ref.id;
}

/** Stickers you saved from posts and chats (users/{uid}/savedStickers), newest first. */
export async function savedStickers(uid: string) {
  const { limit } = await import('firebase/firestore');
  const rows = await getDocs(query(collection(firebase().db, 'users', uid, 'savedStickers'), orderBy('savedAt', 'desc'), limit(24)));
  return rows.docs.map(row => ({ id: row.id, url: row.data().url as string }));
}
