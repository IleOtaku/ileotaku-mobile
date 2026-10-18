const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./test-support.cjs');
function harness({ currentUser = null, token = 'verified-by-firebase', isNewUser = false, beforeToken } = {}) {
  const auth = { currentUser }, calls = [];
  const google = load('src/lib/googleAuth.ts', {
    './firebase': { firebase: () => ({ auth }) }, './auth': { ensureProfile: async user => calls.push(['profile', user.uid]) },
    './googleIdentity': { googleSignInAvailable: true, googleIdToken: async () => { if (beforeToken) await beforeToken(auth); return token; } },
    'firebase/auth': { GoogleAuthProvider: { credential: token => ({ token }) }, getAdditionalUserInfo: () => ({ isNewUser }), signInWithCredential: async (session, credential) => { calls.push(['signIn', credential.token]); return { user: { uid: 'same-web-uid' } }; }, linkWithCredential: async (user, credential) => { calls.push(['link', user.uid, credential.token]); return { user }; } },
  });
  return { ...google, auth, calls };
}
test('Google sign-in exchanges the native ID token with Firebase and preserves the shared UID', async () => {
  const h = harness(); assert.equal(await h.continueWithGoogle(), 'signed-in');
  assert.deepEqual(h.calls, [['signIn', 'verified-by-firebase'], ['profile', 'same-web-uid']]);
  assert.equal(await harness({ isNewUser: true }).continueWithGoogle(), 'new-account');
});
test('Connecting Google links the signed-in account instead of replacing it; cancellation performs no account writes', async () => {
  const h = harness({ currentUser: { uid: 'creator-web-uid' } });
  assert.equal(await h.continueWithGoogle('creator-web-uid'), 'linked');
  assert.deepEqual(h.calls, [['link', 'creator-web-uid', 'verified-by-firebase'], ['profile', 'creator-web-uid']]);
  const cancelled = harness({ token: null }); assert.equal(await cancelled.continueWithGoogle(), 'cancelled'); assert.deepEqual(cancelled.calls, []);
});
test('Google account changes and overlapping requests cannot link or sign into the wrong session', async () => {
  const changed = harness({ currentUser: { uid: 'one' }, beforeToken: auth => { auth.currentUser = { uid: 'two' }; } });
  await assert.rejects(changed.continueWithGoogle('one'), /account changed/); assert.deepEqual(changed.calls, []);
  const wrong = harness(); await assert.rejects(wrong.continueWithGoogle('one'), /Sign in/); assert.deepEqual(wrong.calls, []);
  let release;
  const h = harness({ beforeToken: () => new Promise(resolve => { release = resolve; }) }), first = h.continueWithGoogle();
  assert.equal(await h.continueWithGoogle(), 'cancelled'); release(); await first;
  assert.equal(h.calls.filter(row => row[0] === 'signIn').length, 1);
});
test('Android uses an explicit account picker with the existing web client and treats cancellation quietly', async () => {
  const calls = [], settings = require('../config/google.public.json');
  let response = { type: 'success', data: { idToken: 'native-token' } };
  const native = load('src/lib/googleIdentity.native.ts', {
    'react-native': { Platform: { OS: 'android' } }, '../../config/google.public.json': settings,
    'react-native-nitro-google-signin': { GoogleOneTapSignIn: { configure: options => calls.push(options), checkPlayServices: async value => calls.push(value), presentExplicitSignIn: async () => { if (response instanceof Error) throw response; return response; } }, isSuccessResponse: value => value.type === 'success', isCancelledResponse: value => value.type === 'cancelled', isErrorWithCode: error => !!error.code, statusCodes: { SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED', DEVELOPER_ERROR: 'DEVELOPER_ERROR' } },
  });
  assert.equal(native.googleSignInAvailable, true); assert.equal(await native.googleIdToken(), 'native-token');
  assert.equal(calls[0].webClientId, settings.webClientId); assert.equal(calls[0].offlineAccess, false); assert.equal(calls[0].autoSelectOnSignIn, false); assert.equal(calls[1], true);
  response = { type: 'cancelled', data: null }; assert.equal(await native.googleIdToken(), null);
  response = Object.assign(new Error('native detail'), { code: 'SIGN_IN_CANCELLED' }); assert.equal(await native.googleIdToken(), null);
  response = Object.assign(new Error('developer detail'), { code: 'DEVELOPER_ERROR' }); await assert.rejects(native.googleIdToken(), /isn’t ready/);
  assert.equal(calls.filter(value => value?.webClientId).length, 1);
});
