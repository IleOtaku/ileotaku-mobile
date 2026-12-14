const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./test-support.cjs');
const plain = v => JSON.parse(JSON.stringify(v));

const features = load('src/shared/feedFeatures.ts');
function prefs() {
  const disk = new Map();
  const storage = { getItem: async k => disk.get(k) ?? null, setItem: async (k, v) => { disk.set(k, v); } };
  const lib = load('src/lib/feedPreferences.ts', { '@react-native-async-storage/async-storage': { default: storage, __esModule: true }, '@/shared/feedFeatures': features });
  return { lib, disk };
}
const clip = { id: 'p1', uid: 'alice', hashtags: ['Anime'], soundId: 'snd1', mediaType: 'video' };

test('The app learns the same way as the website: skips push away, watching and taps pull in', () => {
  const { lib } = prefs();
  const NOW = Date.parse('2026-12-14T12:00:00Z');
  const blank = { v: 3, at: NOW, features: {}, recent: [], hiddenPostIds: [], seen: [] };
  let s = lib.applySignal(blank, clip, 'completion', NOW);
  assert.equal(s.features['c:alice'], 3); assert.equal(s.features['s:snd1'], 3); assert.equal(s.features['f:video'], 0.75);
  assert.deepEqual(plain(s.recent), ['p1']);
  s = lib.applySignal(s, clip, 'skip', NOW);
  assert.equal(s.features['c:alice'], 1); assert.deepEqual(plain(s.recent), []);
  s = lib.applySignal(s, clip, 'notInterested', NOW);
  assert.deepEqual(plain(s.hiddenPostIds), ['p1']);
  assert.equal(lib.dwellSignal(900, { video: true, fraction: 0.05 }), 'skip');
  assert.equal(lib.dwellSignal(9000, { video: true, fraction: 0.6 }), 'linger');
  assert.equal(lib.dwellSignal(20000, { video: true, fraction: 1 }), null);
  assert.ok(Math.abs(lib.decayed({ 't:anime': 20 }, NOW, NOW + 14 * 86400000)['t:anime'] - 10) < 1e-9, 'two-week half-life');
});

test('Signals are kept per account on the device and go out with For You requests', async () => {
  const { lib, disk } = prefs();
  await lib.loadFeedInterests('u1');
  lib.recordFeedSignal('u1', clip, 'like');
  lib.recordDwell('u1', { id: 'p2', uid: 'bob', hashtags: ['cooking'], mediaType: 'video' }, 700, { video: true, fraction: 0.02 });
  lib.markSeen('u1', 'p2');
  const context = await lib.feedRequestContext('u1');
  assert.equal(context.interests.features['c:alice'], 5);
  assert.equal(context.interests.features['t:cooking'], -2, 'a fast scroll-past is a skip');
  assert.deepEqual(plain(context.interests.recent), ['p1']);
  assert.deepEqual(plain(context.seen), ['p2']);
  await new Promise(r => setTimeout(r, 0));
  assert.ok(disk.get('ileotaku-feed-preferences-v3:u1').includes('c:alice'), 'saved to the device');
  const guest = await lib.feedRequestContext(null);
  assert.deepEqual(plain(guest.interests.features), {}, 'accounts do not share a model');
  // Reloaded from disk in a fresh session.
  const again = load('src/lib/feedPreferences.ts', { '@react-native-async-storage/async-storage': { default: { getItem: async k => disk.get(k) ?? null, setItem: async () => {} }, __esModule: true }, '@/shared/feedFeatures': features });
  assert.equal((await again.feedRequestContext('u1')).interests.features['c:alice'], 5);
  await lib.resetFeedInterests('u1');
  assert.deepEqual(plain((await lib.feedRequestContext('u1')).interests.features), {});
});

test('Engagement goes to the ranking counters only for signed-in viewers, and never throws', async () => {
  const calls = [];
  const mk = (currentUser) => load('src/lib/feedEngage.ts', {
    './api': { api: async (path, body) => { calls.push({ path, body }); throw Error('offline'); } },
    './firebase': { firebase: () => ({ auth: { currentUser } }) }, './config': { firebaseReady: true },
  });
  mk(null).reportEngagement('p1', 'view');
  assert.equal(calls.length, 0, 'guests are not counted');
  const signed = mk({ uid: 'u1' });
  signed.reportEngagement('p1', 'view');
  signed.reportEngagement('p1', 'watch', 12.5);
  signed.reportEngagement('p1', 'watch', 0);
  signed.reportEngagement('p1', 'watch', 90);
  await new Promise(r => setTimeout(r, 0));
  assert.deepEqual(plain(calls), [{ path: '/api/feed/engage', body: { postId: 'p1', kind: 'view' } }, { path: '/api/feed/engage', body: { postId: 'p1', kind: 'watch', seconds: 12.5 } }], 'watch chunks stay within what the server accepts');
});
