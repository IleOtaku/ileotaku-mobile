import { EmailAuthProvider, GoogleAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import { firebase } from './firebase';
import { api } from './api';
import { googleIdToken } from './googleIdentity';
import { reauthenticateApple } from './appleAuth';

export interface DeletionStatus { status: 'none' | 'requested' | 'processing' | 'cancelled' | 'completed'; requestedAt?: string; dueAt?: string }
export function deletionStatus() { return api<DeletionStatus>('/api/account/deletion'); }
export async function requestAccountDeletion(uid: string, password?: string) {
  const auth = firebase().auth, user = auth.currentUser;
  if (!user || user.uid !== uid) throw Error('Sign in again first.');
  let appleAuthorizationCode: string | undefined;
  if (user.providerData.some(provider => provider.providerId === 'apple.com')) appleAuthorizationCode = await reauthenticateApple(uid);
  else if (user.providerData.some(provider => provider.providerId === 'password')) {
    if (!password || !user.email) throw Error('Confirm your password to continue.');
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
  } else if (user.providerData.some(provider => provider.providerId === 'google.com')) {
    const token = await googleIdToken();
    if (!token) throw Error('Verification was cancelled. Your account is unchanged.');
    if (auth.currentUser?.uid !== uid) throw Error('Your account changed. Please try again.');
    await reauthenticateWithCredential(user, GoogleAuthProvider.credential(token));
  } else throw Error('Sign out, sign back in, then retry account deletion.');
  if (auth.currentUser?.uid !== uid) throw Error('Your account changed. Please try again.');
  await user.getIdToken(true);
  return api<DeletionStatus>('/api/account/deletion', { confirmation: 'DELETE', source: 'native', ...(appleAuthorizationCode ? { appleAuthorizationCode } : {}) });
}
export function cancelAccountDeletion() { return api<DeletionStatus>('/api/account/deletion', { confirmation: 'CANCEL' }); }
