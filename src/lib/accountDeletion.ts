import { EmailAuthProvider, GoogleAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import { api } from './api';
import { firebase } from './firebase';
import { googleIdToken } from './googleIdentity';

export type DeletionStatus = { status: 'none' | 'requested' | 'processing' | 'completed' | 'cancelled' | string; requestedAt?: string; dueAt?: string };

export const deletionStatus = () => api<DeletionStatus>('/api/account/deletion');

/** Which proof of identity this account can give before erasure: its password, or a fresh Google sign-in. */
export function verificationMethod(): 'password' | 'google' | 'unsupported' {
  const user = firebase().auth.currentUser;
  const providers = user?.providerData.map(p => p.providerId) ?? [];
  if (providers.includes('password') && user?.email) return 'password';
  if (providers.includes('google.com')) return 'google';
  return 'unsupported';
}

/**
 * The server refuses erasure unless the sign-in is under five minutes old, so a phone left unlocked
 * can't delete someone's account. Proves identity again, then files the request.
 */
export async function requestDeletion(password?: string): Promise<DeletionStatus | 'cancelled'> {
  const user = firebase().auth.currentUser;
  if (!user) throw new Error('Sign in to continue.');
  const method = verificationMethod();
  if (method === 'password') {
    if (!password) throw new Error('Enter your password to confirm it’s you.');
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email!, password));
  } else if (method === 'google') {
    const token = await googleIdToken();
    if (!token) return 'cancelled';
    await reauthenticateWithCredential(user, GoogleAuthProvider.credential(token));
  } else throw new Error('This account signs in a way the app can’t verify. Request deletion from ileotaku.com instead.');
  await user.getIdToken(true);
  return api<DeletionStatus>('/api/account/deletion', { confirmation: 'DELETE', source: 'native' });
}

export const cancelDeletion = () => api<DeletionStatus>('/api/account/deletion', { confirmation: 'CANCEL', source: 'native' });
