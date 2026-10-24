import { doc, updateDoc } from 'firebase/firestore';
import { firebase } from './firebase';
import type { UserProfile, NotificationCategoryPreferences } from '@/shared/webTypes';
export function hasPlatinum(profile: Pick<UserProfile, 'isPlatinum' | 'platinumUntil' | 'platinumTier' | 'isAdmin' | 'isFounder'> | null | undefined, now = Date.now()) {
  // Match web's authoritative profile flag and enforcePlatinumExpiry policy.
  // Monthly/annual/gifted membership is managed by the backend, not a second mobile subscription.
  if (profile?.isPlatinum !== true) return false;
  const expiry = Date.parse(profile.platinumUntil ?? '');
  return profile.platinumTier !== 'hourly' || profile.isAdmin || profile.isFounder || !Number.isFinite(expiry) || expiry > now;
}
type Editable = Pick<UserProfile, 'favoriteGenre' | 'platinumTagline' | 'showReadingActivity' | 'readingActivityVisibility' | 'hideProfileVisits' | 'reminderTime'>;
export async function saveAccountPreferences(uid: string, patch: Partial<Editable>) {
  const { auth, db } = firebase();
  if (auth.currentUser?.uid !== uid) throw Error('Sign in again to save your preferences.');
  const allowed = new Set(['favoriteGenre', 'platinumTagline', 'showReadingActivity', 'readingActivityVisibility', 'hideProfileVisits', 'reminderTime']);
  if (Object.keys(patch).some(key => !allowed.has(key))) throw Error('Unsupported preference.');
  if (patch.platinumTagline !== undefined && patch.platinumTagline.length > 40) throw Error('Keep your tagline within 40 characters.');
  if (patch.reminderTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(patch.reminderTime)) throw Error('Use a time such as 20:30.');
  await updateDoc(doc(db, 'users', uid), patch);
}
export async function saveNotificationPreference(uid: string, key: keyof NotificationCategoryPreferences, enabled: boolean) {
  if (firebase().auth.currentUser?.uid !== uid) throw Error('Sign in again to save this preference.');
  await updateDoc(doc(firebase().db, 'users', uid), { [`notificationPreferences.${key}`]: enabled });
}
