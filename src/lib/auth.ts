import { createUserWithEmailAndPassword, sendEmailVerification, signInWithCustomToken, signInWithEmailAndPassword, updateProfile, type User } from 'firebase/auth';
import { doc, runTransaction } from 'firebase/firestore';
import { firebase } from './firebase';
import { api } from './api';

export async function ensureProfile(user: User, birthYear?: number) {
  const { db } = firebase();
  const ref = doc(db, 'users', user.uid);
  await runTransaction(db, async tx => {
    const existing = await tx.get(ref);
    if (existing.exists()) {
      // Auth's session listener can create the initial profile before signup finishes.
      // Complete only signup fields; preserve the existing account's roles and entitlements.
      if (birthYear !== undefined) tx.update(ref, { displayName: user.displayName || existing.data().displayName || 'Reader', displayNameLower: (user.displayName || existing.data().displayName || 'Reader').toLowerCase(), birthYear, isAdult: new Date().getFullYear() - birthYear >= 18 });
      return;
    }
    tx.set(ref, { uid: user.uid, displayName: user.displayName || 'Reader', displayNameLower: (user.displayName || 'Reader').toLowerCase(), email: user.email || '', photoURL: user.photoURL || '',
      role: 'reader', tier: 'free', coins: 0, favorites: [], readingList: [], following: [], followers: [],
      isCreator: false, isAdmin: false, isPlatinum: false, createdAt: new Date().toISOString(),
      ...(birthYear ? { birthYear, isAdult: new Date().getFullYear() - birthYear >= 18 } : {}) });
  });
}
export async function claimHandle(uid: string, handle: string, oldHandle?: string) {
  const next = handle.trim().toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(next)) throw new Error('Username must be 3–20 letters, numbers or underscores.');
  if (oldHandle?.toLowerCase() === next) return;
  const { db } = firebase();
  await runTransaction(db, async tx => {
    const ref = doc(db, 'handles', next);
    const existing = await tx.get(ref);
    if (existing.exists() && existing.data().uid !== uid) throw new Error('That username is taken. Choose another.');
    tx.set(ref, { uid, createdAt: new Date().toISOString() });
    if (oldHandle) tx.delete(doc(db, 'handles', oldHandle.toLowerCase()));
    tx.update(doc(db, 'users', uid), { handle: next, handleLower: next, updatedAt: new Date().toISOString() });
  });
}
export async function signIn(identifier: string, password: string) {
  const auth = firebase().auth;
  let user: User;
  if (identifier.includes('@') && !identifier.startsWith('@')) user = (await signInWithEmailAndPassword(auth, identifier.trim(), password)).user;
  else {
    const username = identifier.trim().replace(/^@/, '').toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(username)) throw new Error('Enter your username or email address.');
    const result = await api<{ token: string }>('/api/auth/username-login', { username, password }, false);
    user = (await signInWithCustomToken(auth, result.token)).user;
  }
  await ensureProfile(user);
}
export async function signUp(name: string, email: string, password: string, handle: string, birthYear: number) {
  if (name.trim().length < 2) throw new Error('Enter your name.');
  if (!/^[a-z0-9_]{3,20}$/i.test(handle)) throw new Error('Username must be 3–20 letters, numbers or underscores.');
  if (password.length < 8) throw new Error('Use a password with at least 8 characters.');
  const year = new Date().getFullYear();
  if (!Number.isInteger(birthYear) || birthYear < year - 120 || birthYear > year - 13) throw new Error('You must be at least 13 to join IleOtaku.');
  const available = await api<{ available: boolean }>('/api/auth/username-availability?username=' + encodeURIComponent(handle), undefined, false);
  if (!available.available) throw new Error('That username is taken.');
  const { user } = await createUserWithEmailAndPassword(firebase().auth, email.trim(), password);
  await updateProfile(user, { displayName: name.trim() });
  await ensureProfile(user, birthYear);
  // If a competing signup wins the handle, the account remains usable and Profile can finish it.
  await claimHandle(user.uid, handle);
  await sendEmailVerification(user).catch(() => {});
}
