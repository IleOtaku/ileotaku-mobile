const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { load } = require('./test-support.cjs');

function harness({ os = 'android', ok = true } = {}) {
  const store = new Map(), calls = [];
  const lib = load('src/lib/usagePing.ts', {
    '@react-native-async-storage/async-storage': { getItem: async key => store.get(key) ?? null, setItem: async (key, value) => { store.set(key, value); } },
    'expo-application': { nativeApplicationVersion: '0.14.2' },
    'expo-crypto': { randomUUID: () => '0123abcd-4567-89ef-0123-456789abcdef' },
    'react-native': { Platform: { OS: os } },
    './config': { API_ORIGIN: 'https://www.ileotaku.com' },
    './policy': { apiUrl: (path, origin) => origin + path },
  }, { fetch: async (url, init) => { calls.push({ url, init, body: JSON.parse(init.body) }); return { ok }; } });
  return { lib, calls, store };
}
const NOW = Date.parse('2026-12-21T09:00:00Z');

test('The app reports once a day per account, as the app, with its version and no content', async () => {
  const { lib, calls } = harness();
  const user = { uid: 'ada', getIdToken: async () => 'tok' };
  assert.equal(await lib.pingUsage(user, NOW), true);
  assert.equal(await lib.pingUsage(user, NOW + 3600_000), false, 'same Nigerian day: no second request');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://www.ileotaku.com/api/metrics/ping');
  assert.equal(calls[0].init.headers['x-ileotaku-client'], 'app');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer tok');
  assert.deepEqual(Object.keys(calls[0].body).sort(), ['appVersion', 'visitorId']);
  assert.equal(calls[0].body.appVersion, '0.14.2');
  assert.match(calls[0].body.visitorId, /^[0-9a-f]{32}$/);
  assert.equal(await lib.pingUsage(null, NOW), true, 'signing out counts the phone separately');
  assert.equal(calls[1].init.headers.Authorization, undefined);
  assert.equal(await lib.pingUsage(user, NOW + 86_400_000), true, 'a new day reports again');
  assert.equal(lib.watDay(Date.parse('2026-12-20T23:30:00Z')), '2026-12-21');
});

test('A failed report is retried next time, and the web build never reports', async () => {
  const failing = harness({ ok: false });
  assert.equal(await failing.lib.pingUsage(null, NOW), false);
  assert.equal(failing.store.has('ileotaku:usage-ping:v1'), false);
  const web = harness({ os: 'web' });
  assert.equal(await web.lib.pingUsage(null, NOW), false);
  assert.equal(web.calls.length, 0);
});

test('Admin has a Usage section for every admin, wired to the shared report', () => {
  const overview = fs.readFileSync('src/components/admin/AdminOverview.tsx', 'utf8');
  assert.match(overview, /id: 'Usage'[^\n]*allowed: a => a\.moderation/);
  assert.match(fs.readFileSync('src/app/admin.tsx', 'utf8'), /selectedTab === 'Usage' && <AdminUsage/);
  assert.match(fs.readFileSync('src/components/admin/AdminUsage.tsx', 'utf8'), /'\/api\/admin\/usage'/);
  assert.match(fs.readFileSync('src/providers/Session.tsx', 'utf8'), /pingUsage\(user\)/);
});
