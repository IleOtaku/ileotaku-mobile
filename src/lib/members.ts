import { doc, getDoc } from 'firebase/firestore';
import { api } from './api';
import { firebase } from './firebase';
import { MEMBERSHIP_LIMITS, obaActiveNow } from '@/shared/oba';
import type { UserProfile } from '@/shared/webTypes';

export type Credits = { allowance: number; used: number; left: number };

/** A paying member right now; founders and staff have complimentary Platinum and no credit meter. */
export function hasPaidPlatinum(profile: Pick<UserProfile, 'isPlatinum' | 'platinumUntil' | 'isFounder' | 'isAdmin' | 'obaUntil'> | null | undefined, now = Date.now()) {
  if (!profile || profile.isFounder || profile.isAdmin) return false;
  if (obaActiveNow(profile, now)) return true;
  const until = profile.platinumUntil ? Date.parse(profile.platinumUntil) : NaN;
  return !!profile.isPlatinum && Number.isFinite(until) && until > now;
}

export const periodKey = (date = new Date()) => date.toISOString().slice(0, 7);

/** Normalises the server's monthly record: the allowance is lifted to the member's tier (Oba: 1,000). */
export function creditsFrom(data: { allowance?: unknown; used?: unknown } | undefined, allowance: number): Credits {
  const total = Math.max(typeof data?.allowance === 'number' && data.allowance > 0 ? data.allowance : 0, allowance);
  const used = typeof data?.used === 'number' && data.used > 0 ? data.used : 0;
  return { allowance: total, used, left: Math.max(0, total - used) };
}

/** This month's chapter credits, the same server-written record the web reads. */
export async function monthlyCredits(uid: string, profile: Pick<UserProfile, 'obaUntil'>): Promise<Credits> {
  const allowance = obaActiveNow(profile) ? MEMBERSHIP_LIMITS.oba.credits : MEMBERSHIP_LIMITS.platinum.credits;
  const snap = await getDoc(doc(firebase().db, 'platinumCredits', `${uid}_${periodKey()}`)).catch(() => null);
  return creditsFrom(snap?.data(), allowance);
}

/** The reader's own invite code; the server allocates one the first time. */
export async function referralCode() { return (await api<{ code: string }>('/api/referrals/code', {})).code; }
export const referralLink = (code: string) => `https://ileotaku.com/join?ref=${encodeURIComponent(code)}`;
