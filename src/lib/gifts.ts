import { collection, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query, type Unsubscribe } from 'firebase/firestore';
import { randomUUID } from 'expo-crypto';
import { firebase } from './firebase';
import { api, ApiError } from './api';
import type { GiftContext } from '@/shared/gifts';
import type { UserProfile } from '@/shared/webTypes';

export interface SendGiftInput { toUid: string; giftId: string; quantity: number; context: GiftContext; note?: string; anonymous?: boolean }
export type SendGiftResult = { ok: true; gifterLevel?: number; balance?: number } | { ok: false; message: string; insufficient?: boolean };

/** One clientId per press, so a retried request (flaky network, double tap) never charges twice. */
export async function sendGift(input: SendGiftInput): Promise<SendGiftResult> {
  if (!firebase().auth.currentUser) return { ok: false, message: 'Sign in to send gifts.' };
  const clientId = randomUUID().replace(/[^A-Za-z0-9_-]/g, '');
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const result = await api<{ success?: boolean; gifterLevel?: number; balance?: number; message?: string }>('/api/gifts/send', { ...input, clientId });
      return result.success ? { ok: true, gifterLevel: result.gifterLevel, balance: result.balance } : { ok: false, message: result.message || 'Couldn’t send the gift.' };
    } catch (error) {
      if (error instanceof ApiError) return { ok: false, message: error.message, insufficient: error.status === 402 };
      if (attempt === 1) return { ok: false, message: 'No connection. Your coins weren’t spent; try again.' };
    }
  }
  return { ok: false, message: 'Couldn’t send the gift.' };
}

export interface GiftStats { receivedCoins?: number; receivedCount?: number; sentCoins?: number; sentCount?: number; gifterLevel?: number; byGift?: Record<string, number> }
export interface GiftSupporter { id: string; uid: string | null; displayName: string; photoURL: string | null; anonymous: boolean; coins: number; gifterLevel: number }

export function subscribeGiftStats(uid: string, cb: (stats: GiftStats | null) => void): Unsubscribe {
  return onSnapshot(doc(firebase().db, 'giftStats', uid), snap => cb(snap.exists() ? (snap.data() as GiftStats) : null), () => cb(null));
}

export async function topSupporters(uid: string, take = 10): Promise<GiftSupporter[]> {
  const snap = await getDocs(query(collection(firebase().db, 'giftStats', uid, 'supporters'), orderBy('coins', 'desc'), limit(take)));
  return snap.docs.map(row => ({ id: row.id, ...(row.data() as Omit<GiftSupporter, 'id'>) }));
}

/** Whether this creator can receive gifts (monetisation on). Display only: the server checks its own
 * record before charging anything. Same rule as the website's lib/monetization.ts. */
export function canReceiveGifts(u: Pick<UserProfile, 'isFounder' | 'isAdmin' | 'isBanned' | 'creatorAccessRevoked' | 'isCreator' | 'isPublisher' | 'monetized'> | null | undefined) {
  if (!u) return false;
  if (u.isFounder === true || u.isAdmin === true) return true;
  if (u.isBanned === true || u.creatorAccessRevoked === true) return false;
  if (u.isCreator !== true && u.isPublisher !== true) return false;
  return u.monetized === true;
}

/** Whether each creator can receive gifts, looked up once per creator per session (display only). */
const earnCache = new Map<string, Promise<boolean>>();
export function creatorCanEarn(uid: string): Promise<boolean> {
  let known = earnCache.get(uid);
  if (!known) {
    known = getDoc(doc(firebase().db, 'users', uid)).then(snap => canReceiveGifts(snap.exists() ? (snap.data() as UserProfile) : null)).catch(() => false);
    earnCache.set(uid, known);
  }
  return known;
}
