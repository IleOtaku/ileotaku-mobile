const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { act, create } = require('react-test-renderer');
const { load } = require('./test-support.cjs');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
function fixture() {
  let authChange, session, creates = 0;
  const reads = new Map(), snapshots = new Map(), timers = new Map(); let timerId = 0;
  const { SessionProvider, useSession } = load('src/providers/Session.tsx', {
    react: React, 'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': { AppState: { addEventListener: () => ({ remove() {} }) } },
    '@react-native-async-storage/async-storage': { getItem: key => new Promise(resolve => reads.set(key, resolve)), setItem: async () => {} },
    'firebase/auth': { onAuthStateChanged: (_, next) => { authChange = next; return () => {}; } },
    'firebase/firestore': { doc: (_, ...parts) => parts.join('/'), onSnapshot: (path, next) => { snapshots.set(path, next); return () => snapshots.delete(path); } },
    '@/lib/firebase': { firebase: () => ({ auth: {}, db: {} }) }, '@/lib/config': { firebaseReady: true },
    '@/lib/auth': { ensureProfile: async () => { creates++; } }, '@/lib/policy': { readableError: error => error.message },
    '@/lib/readingProgress': { syncReadingPlaces: async () => {} },
    '@/lib/usagePing': { pingUsage: async () => false },
  }, { setTimeout: (fn, ms) => { const id = ++timerId; timers.set(id, { fn, ms }); return id; }, clearTimeout: id => timers.delete(id) });
  function Probe() { session = useSession(); return null; }
  return { Provider: SessionProvider, Probe, get session() { return session; }, get creates() { return creates; },
    login: uid => authChange(uid ? { uid } : null),
    cached: (uid, value) => reads.get('ileotaku:profile:v1:' + uid)(JSON.stringify(value)),
    snapshot: (uid, value, fromCache = false) => snapshots.get('users/' + uid)({ exists: () => !!value, data: () => value, metadata: { fromCache } }),
    timeout: () => { for (const { fn } of timers.values()) fn(); }, snapshots };
}
test('Existing web membership reaches mobile immediately and late cache cannot downgrade it', async () => {
  const f = fixture(); let root;
  await act(async () => { root = create(React.createElement(f.Provider, null, React.createElement(f.Probe))); });
  await act(async () => f.login('reader'));
  assert.ok(f.snapshots.has('users/reader')); assert.equal(f.creates, 0);
  await act(async () => f.snapshot('reader', { isPlatinum: true, platinumTier: 'monthly' }));
  assert.equal(f.session.profile.isPlatinum, true); assert.equal(f.session.loading, false);
  await act(async () => f.cached('reader', { uid: 'reader', isPlatinum: false }));
  assert.equal(f.session.profile.isPlatinum, true); assert.equal(f.creates, 0);
  await act(async () => f.snapshot('reader', { isPlatinum: false }));
  assert.equal(f.session.profile.isPlatinum, false);
  await act(async () => root.unmount()); assert.equal(f.snapshots.size, 0);
});
test('Offline cached profiles unlock local reading, but cannot leak into a different signed-in account', async () => {
  const f = fixture(); let root;
  await act(async () => { root = create(React.createElement(f.Provider, null, React.createElement(f.Probe))); });
  await act(async () => f.login('first'));
  await act(async () => f.login('second'));
  await act(async () => f.cached('first', { uid: 'first', isPlatinum: true }));
  assert.equal(f.session.user.uid, 'second'); assert.equal(f.session.profile, null);
  await act(async () => f.cached('second', { uid: 'second', isPlatinum: true }));
  assert.equal(f.session.profile.uid, 'second'); assert.equal(f.session.loading, false);
  await act(async () => f.login(null)); assert.equal(f.session.profile, null); assert.equal(f.session.user, null);
  await act(async () => root.unmount());
});
test('An empty offline cache never creates or resets an existing membership and cannot leave an endless spinner', async () => {
  const f = fixture(); let root;
  await act(async () => { root = create(React.createElement(f.Provider, null, React.createElement(f.Probe))); });
  await act(async () => f.login('reader'));
  await act(async () => f.snapshot('reader', null, true));
  assert.equal(f.creates, 0);
  await act(async () => f.timeout()); assert.equal(f.session.loading, false); assert.match(f.session.error, /Connect/);
  await act(async () => f.snapshot('reader', { isPlatinum: true })); assert.equal(f.session.error, ''); assert.equal(f.session.profile.isPlatinum, true);
  await act(async () => root.unmount());
});
