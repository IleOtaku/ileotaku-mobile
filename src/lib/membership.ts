import AsyncStorage from '@react-native-async-storage/async-storage';
import { openBrowserAsync } from 'expo-web-browser';
import { firebase } from './firebase';
import { api } from './api';
import { requireDirectCommerce } from './distribution';
export interface MembershipCatalog {
  plans: { tier: 'monthly' | 'annual'; label: string; priceNGN: number; months: number; coins: number }[];
  /** Oba plans; absent from servers older than the native Oba checkout. */
  obaPlans?: { tier: 'oba_monthly' | 'oba_annual'; label: string; priceNGN: number; months: number; coins: number }[];
  packs: { id: string; coins: number; bonus: number; label: string; priceNGN: number }[];
  verification: { priceNGN: number; coins: number; days: number };
}
export type Purchase = { item: 'platinum'; tier: 'monthly' | 'annual' | 'oba_monthly' | 'oba_annual' } | { item: 'coins'; packId: string } | { item: 'verification' };
const pendingKey = (uid: string) => `ileotaku:payment:pending:${uid}`;
export function membershipCatalog() { return api<MembershipCatalog>('/api/payments/native', undefined, false); }
export async function pendingPayment(uid: string) { return AsyncStorage.getItem(pendingKey(uid)); }
export async function leavePendingCheckout(uid: string) {
  const ref = await pendingPayment(uid);
  if (ref) await AsyncStorage.setItem(`ileotaku:payment:previous:${uid}`, ref);
  await AsyncStorage.removeItem(pendingKey(uid));
}
export async function verifyPendingPayment(uid: string) {
  const user = firebase().auth.currentUser;
  if (user?.uid !== uid) throw Error('Sign in again to verify this payment.');
  const reference = await pendingPayment(uid);
  if (!reference) return false;
  const result = await api<{ success: boolean; message?: string }>('/api/paystack/settle', { idToken: await user.getIdToken(), reference });
  if (!result.success) throw Error(result.message || 'This payment has not been confirmed yet.');
  await AsyncStorage.removeItem(pendingKey(uid));
  return true;
}
export async function purchaseByCard(uid: string, purchase: Purchase) {
  requireDirectCommerce();
  if (firebase().auth.currentUser?.uid !== uid) throw Error('Sign in again to make a purchase.');
  if (await pendingPayment(uid)) throw Error('Check your pending payment before starting another.');
  const result = await api<{ reference: string; authorizationUrl: string }>('/api/payments/native', purchase);
  const url = new URL(result.authorizationUrl);
  if (url.protocol !== 'https:' || url.hostname !== 'checkout.paystack.com' || url.username || url.password || !/^[A-Za-z0-9_-]{8,120}$/.test(result.reference)) throw Error('The payment service returned an invalid checkout.');
  await AsyncStorage.setItem(pendingKey(uid), result.reference);
  await openBrowserAsync(url.href);
  if (firebase().auth.currentUser?.uid !== uid) return false;
  return verifyPendingPayment(uid);
}
export async function purchaseByCoins(uid: string, purchase: Exclude<Purchase, { item: 'coins' }>) {
  requireDirectCommerce();
  const user = firebase().auth.currentUser;
  if (user?.uid !== uid) throw Error('Sign in again to make a purchase.');
  const result = await api<{ success: boolean; message?: string }>('/api/entitlements/coins', { idToken: await user.getIdToken(), ...purchase });
  if (!result.success) throw Error(result.message || 'Couldn’t complete the purchase.');
}
