const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { load } = require('./test-support.cjs');

const FUTURE = '2099-01-01T00:00:00.000Z', PAST = '2000-01-01T00:00:00.000Z';

test('Oba ghost mode keeps a member off story viewer lists, and only while Oba is active', () => {
  const oba = load('src/shared/oba.ts');
  const prefs = load('src/lib/accountPreferences.ts', { 'firebase/firestore': {}, './firebase': { firebase: () => ({}) }, '@/shared/oba': oba });
  assert.equal(prefs.shouldRecordStoryView({ ghostStoryViews: true, obaUntil: FUTURE }), false);
  assert.equal(prefs.shouldRecordStoryView({ ghostStoryViews: true, obaUntil: PAST }), true);
  assert.equal(prefs.shouldRecordStoryView({ ghostStoryViews: false, obaUntil: FUTURE }), true);
  assert.equal(prefs.shouldRecordStoryView(null), true);
  assert.match(fs.readFileSync('src/app/stories/[uid].tsx', 'utf8'), /shouldRecordStoryView\(profile\)/);
  assert.deepEqual([oba.MEMBERSHIP_LIMITS.free.scheduled, oba.MEMBERSHIP_LIMITS.platinum.scheduled, oba.MEMBERSHIP_LIMITS.oba.scheduled], [3, 50, 200]);
});

test('Private messages open in the app window, where Android blocks screenshots and recording', () => {
  const viewer = fs.readFileSync('src/components/messages/MediaViewer.tsx', 'utf8');
  assert.match(viewer, /<ViewerShell protect=\{isProtectedMessage\(message\)\}/);
  assert.match(viewer, /function SecureOverlay[\s\S]*usePreventScreenCapture/);
  assert.match(viewer, /!!message\.viewSettings \|\| !!message\.privateMedia\?\.length \|\| !!message\.privateText/);
  assert.doesNotMatch(viewer.split('function ViewerShell')[1].split('function SecureOverlay')[1], /<Modal/, 'The secure viewer is not a Modal window.');
});

test('Locked profile visitors are never looked up and point to Platinum', () => {
  const screen = fs.readFileSync('src/app/profile-visitors.tsx', 'utf8');
  assert.match(screen, /row\.locked \|\| row\.visitorUid\.startsWith\('anonymous-'\) \? null/);
  assert.match(screen, /See who with Platinum/);
});

test('Notification Reply uses the signed pass in one request, retrying once on a network error', async () => {
  const src = fs.readFileSync('src/lib/notificationActions.ts', 'utf8');
  assert.match(src, /typeof data\.replyToken === 'string'[\s\S]*await quickReply\(data\.replyToken, key, text\)/);
  const calls = [];
  const lib = load('src/lib/notificationActions.ts', {
    'expo-notifications': { AndroidImportance: {}, AndroidNotificationVisibility: {} },
    'expo-task-manager': { isTaskDefined: () => true },
    'expo-crypto': { CryptoDigestAlgorithm: { SHA256: 'SHA256' }, digestStringAsync: async () => 'f'.repeat(64) },
    'react-native': { Platform: { OS: 'web' } },
    './config': { API_ORIGIN: 'https://www.ileotaku.com/' },
  }, {
    fetch: async (url, init) => { calls.push({ url, body: JSON.parse(init.body) }); if (calls.length === 1) throw new TypeError('Network request failed'); return { ok: true, status: 200 }; },
    AbortController, setTimeout, clearTimeout,
  });
  await lib.quickReply('pass', 'key', 'hello');
  assert.equal(calls.length, 2, 'One retry after a network error.');
  assert.equal(calls[1].url, 'https://www.ileotaku.com/api/dms/quick-reply');
  assert.deepEqual(calls[1].body, { token: 'pass', key: 'f'.repeat(40), text: 'hello' });
});
