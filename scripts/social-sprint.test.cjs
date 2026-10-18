const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./test-support.cjs');
function assetsFixture(rows, switchAccount = false) {
  const auth = { currentUser: { uid: 'alice' } }, requests = [];
  const firestore = { collection: (...args) => args.slice(1).join('/'), documentId: () => '__name__', orderBy: () => ({}), limit: take => ({ take }), startAfter: row => ({ after: row.index }), query: (_ref, ...constraints) => Object.assign({}, ...constraints), getDocs: async constraints => { requests.push(constraints); const start = (constraints.after ?? -1) + 1, page = rows.slice(start, start + constraints.take).map((row, i) => ({ id: `m${start + i}`, index: start + i, data: () => row })); if (switchAccount) auth.currentUser = { uid: 'bob' }; return { docs: page, size: page.length }; } };
  return { module: load('src/lib/conversationAssets.ts', { 'firebase/firestore': firestore, './firebase': { firebase: () => ({ auth, db: {} }) }, './messagePresentation': { messageVisible: (message, uid) => !message.deletedFor?.includes(uid) && (!message.expiresAt || message.isKept || Date.parse(message.expiresAt) > Date.now()) }, './policy': { safeMediaUrl: url => typeof url === 'string' && url.startsWith('https://') ? url : undefined } }), requests };
}
test('Shared media scans older pages, expands albums, and never reveals protected, removed or expired media', async () => {
  const base = { senderId: 'bob', text: '', createdAt: '2026-01-01', mediaType: 'image', mediaUrl: 'https://example.test/pic.jpg' };
  const f = assetsFixture([...Array.from({ length: 220 }, () => ({ ...base, mediaType: undefined, text: 'hello' })), { ...base, privateMedia: [{}] }, { ...base, viewSettings: { mode: 'view_once' } }, { ...base, isDeleted: true }, { ...base, expiresAt: '2000-01-01' }, { ...base, deletedFor: ['alice'] }, { ...base, mediaUrls: ['https://example.test/a.jpg', 'https://example.test/b.jpg'] }]);
  const result = await f.module.conversationAssets('chat', 'alice', 'Media'); assert.equal(result.items.length, 2); assert.equal(f.requests.length, 3); assert.equal(result.hasMore, false); assert.equal(result.items[0].mediaUrl, 'https://example.test/a.jpg');
});
test('Switching accounts during shared-media loading cannot return the previous user’s private data', async () => { const f = assetsFixture([], true); await assert.rejects(f.module.conversationAssets('chat', 'alice', 'Media'), /account changed/); });
function storyFixture({ platinum = false, existing = false } = {}) {
  const auth = { currentUser: { uid: 'alice' } }, writes = [], uploads = [];
  const profile = { displayName: 'Alice', isPlatinum: platinum };
  const firestore = { doc: (_db, ...parts) => parts.join('/'), collection: (_db, ...parts) => parts.join('/'), where: () => ({}), query: () => ({}), getDoc: async ref => ({ exists: () => ref.startsWith('users/') || existing, data: () => ref.startsWith('users/') ? profile : { uid: 'alice' } }), getDocs: async () => ({ docs: [] }), runTransaction: async (_db, fn) => fn({ get: async () => ({ exists: () => false }), set: (_ref, data) => writes.push(data) }) };
  const module = load('src/lib/stories.ts', { 'firebase/firestore': firestore, './firebase': { firebase: () => ({ db: {}, auth }) }, './messageMedia': { uploadMessageAttachment: async (...args) => { uploads.push(args); return { mediaUrl: 'https://example.test/story.mp4' }; } } });
  return { module, writes, uploads };
}
test('Free stories keep the shared 24-hour expiry and text needs no upload', async () => { const f = storyFixture(); await f.module.createNativeStory('alice', 'draft', { text: 'Hello world', color: '#123456', duration: 432000000 }, new AbortController().signal, () => {}); assert.equal(f.writes.length, 1); assert.equal(Date.parse(f.writes[0].expiresAt) - Date.parse(f.writes[0].createdAt), 86400000); assert.equal(f.uploads.length, 0); });
test('Story validation rejects oversized videos before upload and retries an existing draft without duplicating it', async () => { const f = storyFixture(); await assert.rejects(f.module.createNativeStory('alice', 'draft', { text: '', color: '#123456', duration: 100, attachment: { kind: 'video', duration: 31 } }, new AbortController().signal, () => {}), /30 seconds/); assert.equal(f.uploads.length, 0); const retry = storyFixture({ existing: true }); assert.equal(await retry.module.createNativeStory('alice', 'draft', { text: 'hello' }, new AbortController().signal, () => {}), 'draft'); assert.equal(retry.writes.length, 0); });
