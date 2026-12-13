import { Platform } from 'react-native';
import * as Apple from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { getAdditionalUserInfo, OAuthProvider, reauthenticateWithCredential, signInWithCredential, updateProfile } from 'firebase/auth';
import { ensureProfile } from './auth';
import { firebase } from './firebase';
import { doc, updateDoc } from 'firebase/firestore';

async function appleCredential() {
  if (Platform.OS !== 'ios' || !(await Apple.isAvailableAsync())) throw Error('Apple sign-in is unavailable on this device.');
  const nonce = Crypto.randomUUID() + Crypto.randomUUID();
  const response = await Apple.signInAsync({ requestedScopes: [Apple.AppleAuthenticationScope.FULL_NAME, Apple.AppleAuthenticationScope.EMAIL], nonce: await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce) });
  if (!response.identityToken) throw Error('Apple could not finish signing you in.');
  return { response, credential: new OAuthProvider('apple.com').credential({ idToken: response.identityToken, rawNonce: nonce }) };
}
export async function continueWithApple() {
  const auth = firebase().auth, initial = auth.currentUser?.uid;
  try {
    const { response, credential } = await appleCredential();
    if (auth.currentUser?.uid !== initial) throw Error('Your account changed. Please try again.');
    const result = await signInWithCredential(auth, credential);
    const isNew = getAdditionalUserInfo(result)?.isNewUser;
    const name = response.fullName ? Apple.formatFullName(response.fullName).trim() : '';
    if (isNew && name && !result.user.displayName) await updateProfile(result.user, { displayName: name });
    await ensureProfile(result.user);
    if (isNew && name && auth.currentUser?.uid === result.user.uid) await updateDoc(doc(firebase().db, 'users', result.user.uid), { displayName: name, displayNameLower: name.toLowerCase() });
    return isNew ? 'new-account' : 'signed-in';
  } catch (error) { if ((error as { code?: string }).code === 'ERR_REQUEST_CANCELED') return 'cancelled'; throw error; }
}
export async function reauthenticateApple(uid: string) {
  const auth = firebase().auth;
  if (auth.currentUser?.uid !== uid) throw Error('Sign in again first.');
  const { response, credential } = await appleCredential();
  if (auth.currentUser?.uid !== uid) throw Error('Your account changed. Please try again.');
  await reauthenticateWithCredential(auth.currentUser, credential);
  if (!response.authorizationCode) throw Error('Apple did not return a deletion authorization. Please try again.');
  // Used once by the backend to revoke Apple tokens; never persist this code on the device.
  return response.authorizationCode;
}
