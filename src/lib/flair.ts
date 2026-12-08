import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { collection, doc, getDoc, getDocs, limit, query, where } from 'firebase/firestore';
import { firebase } from './firebase';
import { api } from './api';
import { DEFAULT_FLAIR, type FlairRecord } from '@/shared/oba';
import { OFFICIAL_PACKS, packOnSale, resolveFlair, wellFormedItems, type CreatorPackDraft, type FlairPack, type PackSlot, type ResolvedFlair } from '@/shared/packs';

/**
 * Every active Oba member's flair plus everyone wearing pack items, loaded once per session with two
 * small queries (the same public flair/{uid} records the website reads), so any avatar or name can
 * render its effect with no per-user reads.
 */
let map: Record<string, FlairRecord> = {};
const listeners = new Set<() => void>();
function emit() { for (const listener of listeners) listener(); }
function subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }

let loading: Promise<void> | null = null;
export function loadFlair(force = false): Promise<void> {
  if (loading && !force) return loading;
  const flair = collection(firebase().db, 'flair');
  loading = Promise.all([
    getDocs(query(flair, where('until', '>', new Date().toISOString()), limit(1000))),
    getDocs(query(flair, where('packed', '==', true), limit(2000))).catch(() => null),
  ]).then(([oba, packed]) => {
    const next: Record<string, FlairRecord> = {};
    for (const snap of [oba, packed]) snap?.docs.forEach(row => { next[row.id] = { ...DEFAULT_FLAIR, ...(row.data() as FlairRecord), uid: row.id }; });
    map = next; emit();
  }).catch(() => { loading = null; });
  return loading;
}

/** Replace one member's record after a server write (save flair / equip a pack). */
export function putFlair(record: FlairRecord) {
  map = { ...map, [record.uid]: { ...DEFAULT_FLAIR, ...record } }; emit();
}

export function useFlairRecord(uid: string | null | undefined): FlairRecord | null {
  useEffect(() => { void loadFlair(); }, []);
  return useSyncExternalStore(subscribe, () => (uid ? map[uid] ?? null : null));
}

/** What this uid shows right now (Oba effects and/or pack items), or null. */
export function useFlair(uid: string | null | undefined): ResolvedFlair | null {
  const record = useFlairRecord(uid);
  return useMemo(() => resolveFlair(record), [record]);
}

export function flairOf(uid: string | null | undefined): ResolvedFlair | null {
  return uid ? resolveFlair(map[uid]) : null;
}

type Choice = Partial<Pick<FlairRecord, 'name' | 'aura' | 'entrance' | 'accent'>>;
/** An Oba member saves their effects (the website's /api/oba/flair). */
export async function saveFlair(choice: Choice) {
  const result = await api<{ ok?: boolean; message?: string; flair?: FlairRecord }>('/api/oba/flair', choice);
  if (!result.flair) throw Error(result.message || 'Couldn’t save your flair.');
  putFlair(result.flair);
  return result.flair;
}

/* ------------------------------------------------------------------ packs */

/** Every pack someone could see in the store: official ones from the shared catalogue, plus
 * creator packs an admin approved. Vaulted (limited, off-sale) official packs are included so
 * owners can still wear them. */
export async function packCatalogue(): Promise<FlairPack[]> {
  const creator = await getDocs(query(collection(firebase().db, 'flairPacks'), where('status', '==', 'approved'), limit(200)))
    .then(snap => snap.docs.map(row => ({ ...(row.data() as FlairPack), id: row.id, official: false })).filter(pack => wellFormedItems(pack.items)))
    .catch(() => [] as FlairPack[]);
  return [...OFFICIAL_PACKS, ...creator.sort((a, b) => (b.sales ?? 0) - (a.sales ?? 0))];
}

/** Packs this account owns (users/{uid}/packs, written only by the server). */
export async function ownedPacks(uid: string): Promise<Set<string>> {
  const snap = await getDocs(collection(firebase().db, 'users', uid, 'packs'));
  return new Set(snap.docs.map(row => row.id));
}

/** A delisted creator pack an owner still has, which the catalogue query no longer returns. */
export async function packById(id: string): Promise<FlairPack | null> {
  const official = OFFICIAL_PACKS.find(pack => pack.id === id);
  if (official) return official;
  const snap = await getDoc(doc(firebase().db, 'flairPacks', id)).catch(() => null);
  if (!snap?.exists()) return null;
  const pack = { ...(snap.data() as FlairPack), id: snap.id, official: false };
  return wellFormedItems(pack.items) ? pack : null;
}

export function canBuy(pack: FlairPack, now = Date.now()) { return packOnSale(pack, now); }

export async function buyPack(packId: string) {
  return api<{ success?: boolean; edition?: number; alreadyOwned?: boolean; balance?: number; message?: string }>('/api/packs/buy', { packId });
}

/** Wear a pack (or take everything off with packId null). Updates everyone's view of you at once. */
export async function equipPack(packId: string | null, slot: PackSlot | 'all') {
  const result = await api<{ success?: boolean; flair?: FlairRecord; message?: string }>('/api/packs/equip', { packId, slot });
  if (result.flair) putFlair(result.flair);
  return result;
}

/* --------------------------------------------------------- creator packs */

export interface MyCreatorPack { id: string; name: string; status: 'pending' | 'approved' | 'rejected' | 'delisted' | string; rejectionReason?: string; sales?: number; priceCoins?: number; accent?: string; createdAt?: string }

/** Packs this creator has sent in, newest first, whatever their review status. */
export async function myCreatorPacks(uid: string): Promise<MyCreatorPack[]> {
  const snap = await getDocs(query(collection(firebase().db, 'flairPacks'), where('creatorUid', '==', uid)));
  return snap.docs.map(row => ({ ...(row.data() as Omit<MyCreatorPack, 'id'>), id: row.id }))
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
}

/** Send a pack for review (monetised creators only; the server checks and sets the price). */
export function submitPack(draft: CreatorPackDraft) {
  return api<{ success?: boolean; packId?: string }>('/api/packs/submit', draft);
}
