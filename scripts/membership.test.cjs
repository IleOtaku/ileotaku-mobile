const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./test-support.cjs');
const plain = value => JSON.parse(JSON.stringify(value));
function setup() {
  const saved = new Map(), calls = []; let uid = 'alpha', closeBrowser = async () => {};
  const current = { uid: 'alpha', getIdToken: async () => 'verified-user-token' };
  const firebase = () => ({ auth: { currentUser: uid ? { ...current, uid } : null } });
  let settle = async () => ({ success: true });
  const api = async (path, body) => {
    calls.push({ path, body });
    if (path === '/api/payments/native') return { reference: 'native-reference-123', authorizationUrl: 'https://checkout.paystack.com/test-checkout' };
    if (path === '/api/paystack/settle') return settle();
    return { success: true };
  };
  const lib = load('src/lib/membership.ts', {
    '@react-native-async-storage/async-storage': { getItem: async key => saved.get(key) || null, setItem: async (key, value) => { saved.set(key, value); }, removeItem: async key => { saved.delete(key); } },
    'expo-web-browser': { openBrowserAsync: async () => closeBrowser() }, './firebase': { firebase }, './api': { api }, './distribution': { requireDirectCommerce() {} },
  });
  return { lib, calls, saved, switch: value => { uid = value; }, browser: fn => { closeBrowser = fn; }, settle: fn => { settle = fn; } };
}
test('Closing checkout never grants membership without server confirmation', async () => {
  const f = setup(); f.settle(async () => { throw Error('Payment has not succeeded'); });
  await assert.rejects(f.lib.purchaseByCard('alpha', { item: 'platinum', tier: 'monthly' }), /not succeeded/);
  assert.equal(await f.lib.pendingPayment('alpha'), 'native-reference-123');
  assert.equal(f.calls.filter(call => call.path === '/api/paystack/settle').length, 1);
  f.settle(async () => ({ success: true })); assert.equal(await f.lib.verifyPendingPayment('alpha'), true); assert.equal(await f.lib.pendingPayment('alpha'), null);
});
test('An account switch during checkout cannot settle or expose the previous account payment', async () => {
  const f = setup(); f.browser(async () => f.switch('beta'));
  assert.equal(await f.lib.purchaseByCard('alpha', { item: 'platinum', tier: 'annual' }), false);
  assert.equal(f.calls.some(call => call.path === '/api/paystack/settle'), false);
  assert.equal(await f.lib.pendingPayment('beta'), null);
  await assert.rejects(f.lib.verifyPendingPayment('alpha'), /Sign in again/);
});
test('Coins purchases use the verified session, and cancelled checkout can be left without claiming payment', async () => {
  const f = setup(); await f.lib.purchaseByCoins('alpha', { item: 'verification' });
  assert.deepEqual(plain(f.calls[0]), { path: '/api/entitlements/coins', body: { idToken: 'verified-user-token', item: 'verification' } });
  f.settle(async () => { throw Error('cancelled'); });
  await assert.rejects(f.lib.purchaseByCard('alpha', { item: 'coins', packId: 'pack-50' }));
  await f.lib.leavePendingCheckout('alpha'); assert.equal(await f.lib.pendingPayment('alpha'), null);
  assert.equal(f.saved.get('ileotaku:payment:previous:alpha'), 'native-reference-123');
});
test('Legacy apex API configuration sends authenticated requests directly to the canonical host', async () => {
  const origin = load('src/lib/apiOrigin.ts').canonicalApiOrigin('https://ileotaku.com');
  let requested;
  const { api } = load('src/lib/api.ts', { './config': { API_ORIGIN: origin, firebaseReady: true }, './firebase': { firebase: () => ({ auth: { currentUser: { getIdToken: async () => 'token' } } }) }, './policy': load('src/lib/policy.ts') }, { fetch: async (url, options) => { requested = { url, options }; return { ok: true, status: 200, json: async () => ({ ready: true }) }; } });
  assert.equal((await api('/api/calls/config')).ready, true);
  assert.equal(new URL(requested.url).hostname, 'www.ileotaku.com');
  assert.equal(requested.options.headers.Authorization, 'Bearer token');
});
