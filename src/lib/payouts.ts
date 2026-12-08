import { doc, getDoc } from 'firebase/firestore';
import { api } from './api';
import { firebase } from './firebase';

/**
 * Creator money, mirroring the website's lib/payouts.ts and lib/earningsConfig.ts. Nothing here
 * writes an amount: balances come from the server ledger (/api/creator/earnings) and bank details
 * are only saved by the server after Paystack resolves the account name.
 */
export const CREATOR_SHARE_BPS = { chapterUnlock: 7000, tip: 8500, stickerSale: 7000, flairPackSale: 7000, gift: 8000, platinum: 6000 } as const;
export const MIN_PAYOUT_KOBO = 100_000;

export type LedgerEntryType = 'chapter_unlock' | 'tip' | 'gift' | 'sticker_sale' | 'flair_pack_sale' | 'platinum_pool' | 'platinum_credit' | 'adjustment' | 'clawback' | 'payout' | 'payout_returned' | 'payout_direct';
export const ENTRY_LABEL: Record<LedgerEntryType, string> = {
  chapter_unlock: 'Chapter unlock', tip: 'Tip', gift: 'Gift', sticker_sale: 'Sticker pack sale', flair_pack_sale: 'Flair pack sale',
  platinum_pool: 'Platinum reads (before credits)', platinum_credit: 'Platinum credits', adjustment: 'Adjustment', clawback: 'Correction',
  payout: 'Payout sent', payout_returned: 'Payout returned', payout_direct: 'Payout',
};

export interface CreatorBalance { availableKobo: number; reservedKobo: number; pendingKobo?: number; lifetimeEarnedKobo: number; lifetimePaidOutKobo: number }
export interface LedgerEntry { id: string; type: LedgerEntryType; amountKobo: number; period: string; description: string; createdAt: string }
export interface MyEarnings {
  period: string;
  balance: CreatorBalance;
  summary: { chapterUnlockKobo: number; tipKobo: number; giftKobo?: number; stickerKobo: number; packKobo?: number; platinumKobo: number; adjustmentKobo: number; totalKobo: number };
  platinumCredits: number;
  holdDays: number;
  nextAvailableAt: string | null;
  recentEntries: LedgerEntry[];
  minimumPayoutKobo: number;
  payoutHold: string | null;
  payoutsEnabled: boolean;
}
export interface PayoutDetails { bankCode: string; bankName: string; accountNumber: string; accountName: string; updatedAt: string; changedAt?: string }
export interface Bank { name: string; code: string }

export function formatNGN(amount: number) {
  return `₦${(Math.round(amount * 100) / 100).toLocaleString('en-NG', { maximumFractionDigits: 2 })}`;
}
export function formatKobo(kobo: number) {
  return (kobo < 0 ? '−' : '') + formatNGN(Math.abs(kobo) / 100);
}
export function periodLabel(period: string) {
  const [y, m] = period.split('-').map(Number);
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, 1)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}
/** Recent calendar months, most recent first ("YYYY-MM", UTC). */
export function recentPeriods(count = 6, from = new Date()) {
  return Array.from({ length: count }, (_, i) => new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() - i, 1)).toISOString().slice(0, 7));
}
/** Share of the payout minimum reached, 0–100. */
export function payoutProgress(availableKobo: number, minimumKobo = MIN_PAYOUT_KOBO) {
  if (minimumKobo <= 0) return 100;
  return Math.max(0, Math.min(100, Math.round((availableKobo / minimumKobo) * 100)));
}
/** A bank account number is a 10-digit NUBAN. Strips anything else the keyboard lets through. */
export function cleanAccountNumber(raw: string) {
  return raw.replace(/\D/g, '').slice(0, 10);
}
export function filterBanks(banks: Bank[], query: string) {
  const q = query.trim().toLowerCase();
  return q ? banks.filter(b => b.name.toLowerCase().includes(q)) : banks;
}
export function maskAccount(accountNumber: string) {
  return `•••• ${accountNumber.slice(-4)}`;
}

export function myEarnings(period?: string) {
  return api<MyEarnings>(`/api/creator/earnings${period ? `?period=${encodeURIComponent(period)}` : ''}`);
}
export async function myPayoutDetails(uid: string): Promise<PayoutDetails | null> {
  const snap = await getDoc(doc(firebase().db, 'users', uid, 'payoutDetails', 'bank'));
  return snap.exists() ? snap.data() as PayoutDetails : null;
}
export async function banks(): Promise<Bank[]> {
  const list = await api<Bank[]>('/api/paystack/banks', undefined, false);
  return Array.isArray(list) ? list.filter(b => typeof b?.name === 'string' && typeof b?.code === 'string') : [];
}
export async function verifyAccount(accountNumber: string, bankCode: string) {
  const res = await api<{ account_name: string }>(`/api/paystack/verify-account?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(bankCode)}`);
  return res.account_name;
}
export function saveBankAccount(uid: string, bank: Bank, accountNumber: string, accountName: string) {
  return api<{ success: boolean }>('/api/paystack/create-recipient', { bankCode: bank.code, bankName: bank.name, accountNumber, accountName, creatorUid: uid });
}
