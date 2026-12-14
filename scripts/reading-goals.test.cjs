const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./test-support.cjs');
function fixture() {
  const docs = new Map([['users/reader', { displayName: 'Reader', chaptersRead: 7, isPlatinum: true, platinumTier: 'annual' }]]), writes = [], requests = [];
  let uid = 'reader';
  const ref = (parent, ...parts) => ({ path: [parent?.path, ...parts].filter(Boolean).join('/') });
  const snapshot = r => ({ id: r.path.split('/').pop(), exists: () => docs.has(r.path), data: () => docs.get(r.path) });
  const sdk = {
    doc: ref, collection: ref, orderBy: () => null, where: () => null, limit: () => null, query: r => r,
    arrayUnion: (...values) => values,
    getDocs: async r => ({ docs: r.path === 'communityChallenges' ? [{ id: 'challenge', data: () => ({ startsAt: '2026-01-01' }) }] : [] }),
    runTransaction: async (_, fn) => fn({ get: async r => snapshot(r), set(r, value) { docs.set(r.path, { ...docs.get(r.path), ...value }); writes.push({ path: r.path, value }); }, update(r, value) { docs.set(r.path, { ...docs.get(r.path), ...value }); writes.push({ path: r.path, value }); } }),
  };
  const mocks = { 'firebase/firestore': sdk, './firebase': { firebase: () => ({ db: {}, auth: { currentUser: { uid } } }) }, './api': { api: async (...args) => requests.push(args) }, '@/shared/oba': load('src/shared/oba.ts') };
  mocks['./accountPreferences'] = load('src/lib/accountPreferences.ts', mocks);
  mocks['./readingInsights'] = load('src/lib/readingInsights.ts', mocks);
  return { ...load('src/lib/readingGoals.ts', mocks), docs, writes, requests, setUid: value => uid = value };
}
test('Reading retries preserve web progress and count each native chapter once for personal and community goals', async () => {
  const f = fixture(), monthly = 'challenges/reader/entries/monthly_' + new Date().toISOString().slice(0, 7);
  f.docs.set(monthly, { current: 19, target: 20, reward: 50, completed: false });
  assert.equal((await f.recordChapterRead('reader', 'book', 'first', 0, 3)).justCompleted, false);
  await f.recordChapterRead('reader', 'book', 'first', 0, 3);
  assert.equal(f.docs.get(monthly).current, 20); assert.equal(f.docs.get(monthly).target, 50);
  assert.equal(f.docs.get('users/reader').chaptersRead, 8);
  assert.equal(f.docs.get('communityChallenges/challenge/participants/reader').chapters, 1);
  assert.equal(f.docs.get('users/reader/seriesProgress/book').completed, false);
  assert.ok(f.writes.every(({ value }) => !['coins', 'isPlatinum', 'streakDays'].some(key => Object.hasOwn(value, key))));
  assert.ok(f.requests.some(([path]) => path === '/api/coins/reading-reward'));
});
test('Completed goals do not change target when membership changes; switching accounts cannot write', async () => {
  const f = fixture(), monthly = 'challenges/reader/entries/monthly_' + new Date().toISOString().slice(0, 7);
  f.docs.set(monthly, { current: 20, target: 20, reward: 50, completed: true });
  assert.equal((await f.recordChapterRead('reader', 'book', 'last', 2, 3)).justCompleted, true, 'finishing the series shows "all caught up"');
  assert.equal(f.docs.get(monthly).target, 20); assert.equal(f.docs.get(monthly).reward, 50);
  assert.equal(f.docs.get('users/reader/seriesProgress/book').completed, true);
  assert.equal((await f.recordChapterRead('reader', 'book', 'last', 2, 3)).justCompleted, false, 'only the first time');
  f.setUid('other'); const before = f.writes.length;
  await assert.rejects(f.recordChapterRead('reader', 'book', 'new', 0, 3), /Sign in/); assert.equal(f.writes.length, before);
});
test('Inbox pending rows sort immediately, retain the clock and never fabricate read receipts', () => {
  const { inboxWithPending } = load('src/lib/outboxCore.ts');
  const chats = [{ id: 'room', lastMessage: 'old', lastMessageAt: '2026-01-01', lastMessageSeenBy: ['other'] }, { id: 'second', lastMessageAt: '2026-01-02' }];
  const result = inboxWithPending(chats, [{ id: 'draft', conversationId: 'room', senderId: 'reader', createdAt: '2026-01-03', text: 'new', options: {}, status: 'waiting' }]);
  assert.equal(result[0].id, 'room'); assert.equal(result[0].pending, true); assert.equal(result[0].lastMessageSeenBy.length, 0); assert.match(result[0].lastMessage, /Sending · new/); assert.equal(chats[0].lastMessage, 'old');
});
test('Web gradients become native colors, unsupported CSS is rejected', () => {
  const { bubbleGradient } = load('src/lib/dmAppearance.ts');
  assert.deepEqual(Array.from(bubbleGradient('linear-gradient(135deg, #34264e, #482c3b)')), ['#34264e', '#482c3b']);
  assert.equal(bubbleGradient('url(https://example.test/image)'), null);
  assert.equal(bubbleGradient('linear-gradient(#123456, #abcdef); background: red'), null);
});
