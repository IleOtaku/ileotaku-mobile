const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
function load(file, mocks = {}, globals = {}) {
  const module = { exports: {} };
  const compiled = ts.transpileModule(fs.readFileSync(path.resolve(file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(compiled, { module, exports: module.exports, URL, Error, Date, Set, Math, AbortController, setTimeout, clearTimeout, console, ...globals, require(name) {
    if (Object.hasOwn(mocks, name)) return mocks[name];
    if (name.startsWith('.')) return load(path.resolve(path.dirname(file), name) + '.ts', mocks, globals);
    throw Error('Unexpected dependency: ' + name);
  } }, { filename: file });
  return module.exports;
}
const policy = load('src/lib/policy.ts');
test('Bearer API destinations cannot redirect credentials to another origin', () => {
  assert.equal(policy.apiUrl('/api/creator/account', 'https://ileotaku.com'), 'https://ileotaku.com/api/creator/account');
  for (const value of ['https://attacker.test/api', '//attacker.test/api', '/api/\\attacker', '/api/x\nHeader: injected']) assert.throws(() => policy.apiUrl(value, 'https://ileotaku.com'));
  for (const value of ['http://ileotaku.com', 'https://user:pass@ileotaku.com', 'https://ileotaku.com/untrusted']) assert.throws(() => policy.apiUrl('/api/x', value));
});
test('Guest discovery excludes private, draft, hidden and adult-only content', () => {
  assert.equal(policy.isPublicContent({}), true);
  for (const value of [{ isHidden: true }, { isDraft: true }, { status: 'draft' }, { visibility: 'private' }, { ageRating: 'R' }, { isDeleted: true }]) assert.equal(policy.isPublicContent(value), false);
  assert.equal(policy.isPublicContent({ ageRating: 'R' }, true), true);
  assert.equal(policy.safeMediaUrl('file:///private/data'), undefined);
  assert.equal(policy.safeMediaUrl('https://user:pass@example.com/a'), undefined);
});
test('Tour offers respect first guests, completion and the exact signup month boundary', () => {
  const now = Date.now();
  assert.equal(policy.shouldOfferTour(null, false, now), true);
  assert.equal(policy.shouldOfferTour(null, true, now), false);
  assert.equal(policy.shouldOfferTour(new Date(now - 30 * 86400000).toISOString(), false, now), true);
  assert.equal(policy.shouldOfferTour(new Date(now - 31 * 86400000).toISOString(), false, now), false);
  assert.equal(policy.shouldOfferTour('invalid', false, now), false);
});
test('Native requests refresh expired read tokens but never replay a mutation', async () => {
  const refreshed = [], requests = [];
  let responses = [new Response('{}', { status: 401 }), new Response('{"ok":true}')];
  const client = load('src/lib/api.ts', {
    './config': { API_ORIGIN: 'https://ileotaku.com', firebaseReady: true },
    './firebase': { firebase: () => ({ auth: { currentUser: { getIdToken: async refresh => { refreshed.push(refresh); return refresh ? 'fresh' : 'old'; } } } }) },
    './policy': policy,
  }, { fetch: async (url, options) => { requests.push({ url, options }); return responses.shift(); } });
  assert.equal((await client.api('/api/verification/application')).ok, true);
  assert.deepEqual(refreshed, [false, true]);
  assert.equal(requests[1].options.headers.Authorization, 'Bearer fresh');
  responses = [new Response('{}', { status: 401 })]; requests.length = 0;
  await assert.rejects(client.api('/api/creator/account', {}), error => error.status === 401);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, 'https://ileotaku.com/api/creator/account');
});
test('Native Firebase auth uses persistent storage and reuses a single SDK instance', () => {
  const storage = {}, auth = {}, db = {};
  let initialised = 0, persistenceStorage;
  const client = load('src/lib/firebase.native.ts', {
    '@react-native-async-storage/async-storage': { __esModule: true, default: storage },
    'firebase/app': { getApps: () => [], initializeApp: () => ({}) },
    'firebase/auth': { getAuth: () => auth, initializeAuth: (_, options) => { initialised++; assert.equal(options.persistence, 'persistent'); return auth; }, getReactNativePersistence: value => { persistenceStorage = value; return 'persistent'; } },
    'firebase/firestore': { getFirestore: () => db },
    './config': { firebaseReady: true, firebaseConfig: {} },
  });
  assert.equal(client.firebase().auth, auth); assert.equal(client.firebase().db, db);
  assert.equal(initialised, 1); assert.equal(persistenceStorage, storage);
});
test('The feed retains web reach policy and spreads consecutive authors', () => {
  const { viewerSees, interleaveFeedAuthors } = load('src/shared/feedAlgorithm.ts');
  const post = { id: 'one', uid: 'creator', isVerified: false, boostLevel: 0 };
  assert.equal(viewerSees(post, 'creator', false), true);
  assert.equal(viewerSees(post, 'follower', true), true);
  const items = interleaveFeedAuthors([{ id: 1, uid: 'a' }, { id: 2, uid: 'a' }, { id: 3, uid: 'b' }]);
  assert.deepEqual(Array.from(items, p => p.id), [1, 3, 2]);
});
test('Completing a signup after the session listener runs preserves account entitlements', async () => {
  let profile = { uid: 'user', displayName: 'Reader', isCreator: false, tier: 'free', coins: 0, readingList: ['saved'] };
  const db = {};
  const auth = load('src/lib/auth.ts', {
    'firebase/auth': {},
    'firebase/firestore': { doc: (_, ...segments) => segments.join('/'), runTransaction: async (_, callback) => callback({ get: async () => ({ exists: () => true, data: () => profile }), update: (_, patch) => { profile = { ...profile, ...patch }; } }) },
    './firebase': { firebase: () => ({ db }) }, './api': {},
  });
  await auth.ensureProfile({ uid: 'user', displayName: 'New Creator' }, 2000);
  assert.equal(profile.displayName, 'New Creator'); assert.equal(profile.isAdult, true);
  assert.equal(profile.isCreator, false); assert.equal(profile.coins, 0); assert.deepEqual(profile.readingList, ['saved']);
});
test('Actual Firebase SDK modules register auth against the same app instance', async () => {
  const { initializeApp, deleteApp } = require('firebase/app');
  const { getAuth } = require('firebase/auth');
  const { getFirestore } = require('firebase/firestore');
  const app = initializeApp(require('../config/firebase.public.json'), 'native-contract-smoke-' + Date.now());
  try { assert.equal(getAuth(app).app, app); assert.equal(getFirestore(app).app, app); }
  finally { await deleteApp(app); }
});
