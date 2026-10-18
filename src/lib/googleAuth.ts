import { GoogleAuthProvider, getAdditionalUserInfo, linkWithCredential, signInWithCredential } from 'firebase/auth';
import { ensureProfile } from './auth';
import { firebase } from './firebase';
import { googleIdToken } from './googleIdentity';
export { googleSignInAvailable } from './googleIdentity';

let pending = false;
export async function continueWithGoogle(linkToUid?: string): Promise<'cancelled' | 'signed-in' | 'new-account' | 'linked'> {
  if (pending) return 'cancelled';
  const auth = firebase().auth, initialUid = auth.currentUser?.uid;
  if (linkToUid && initialUid !== linkToUid) throw new Error('Sign in to your account again before connecting Google.');
  pending = true;
  try {
    const token = await googleIdToken();
    if (!token) return 'cancelled';
    if (auth.currentUser?.uid !== initialUid) throw new Error('Your account changed. Please try again.');
    // Firebase verifies the Google ID token; never create sessions from client profile fields.
    const credential = GoogleAuthProvider.credential(token);
    const result = linkToUid ? await linkWithCredential(auth.currentUser!, credential) : await signInWithCredential(auth, credential);
    await ensureProfile(result.user);
    return linkToUid ? 'linked' : getAdditionalUserInfo(result)?.isNewUser ? 'new-account' : 'signed-in';
  } finally { pending = false; }
}
