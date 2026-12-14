const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { act, create } = require('react-test-renderer');
const { load } = require('./test-support.cjs');
const experience = load('src/lib/experience.ts');
const policy = load('src/lib/policy.ts');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const plain = value => JSON.parse(JSON.stringify(value));
function deferred() { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }

test('Corrupt or out-of-range device preferences cannot break the reader', () => {
  const normal = experience.normalizePreferences({ motion: 'lots', haptics: 'true', autoplay: false, fontSize: 100, lineHeight: NaN, readerTheme: 'unknown' });
  assert.deepEqual(plain(normal), { ...plain(experience.defaultPreferences), autoplay: false, fontSize: 28 });
  assert.equal(experience.normalizePreferences({ fontSize: -3, lineHeight: 9 }).fontSize, 14);
  assert.equal(experience.normalizePreferences({ lineHeight: 9 }).lineHeight, 2.2);
  assert.equal(experience.normalizePreferences(null).readerTheme, 'night');
});
test('Reading does not mark a book finished before reaching the end', () => {
  assert.equal(experience.readingPercent(0, 1, 9, 10), 99);
  assert.equal(experience.readingPercent(0, 1, 9, 10, true), 100);
  assert.equal(experience.readingPercent(1, 3, 4, 10), 50);
  assert.equal(experience.readingPercent(0, 0, 0, 0), 0);
  assert.equal(experience.readingStatus({ progress: 99 }), 'Reading');
  assert.equal(experience.readingStatus({ progress: 100 }), 'Finished');
  assert.equal(experience.readingStatus({ progress: NaN }), 'Unread');
});
test('Restoring position never sends a reader to another chapter or outside its paragraphs', () => {
  assert.equal(experience.restoreParagraph({ chapterIndex: 3, paragraphIndex: 250 }, 3, 25), 24);
  assert.equal(experience.restoreParagraph({ chapterIndex: 2, paragraphIndex: 15 }, 3, 25), 0);
  assert.equal(experience.restoreParagraph({ chapterIndex: 3, paragraphIndex: -1 }, 3, 25), 0);
  assert.equal(experience.restoreParagraph({ chapterIndex: 3, paragraphIndex: NaN }, 3, 25), 0);
});
test('Library filters and continue reading derive from the shared progress rather than new status flags', () => {
  const works = [{ id: 'a', title: 'Moon', authorName: 'A' }, { id: 'b', title: 'River', authorName: 'B' }, { id: 'c', title: 'Ash', authorName: 'C' }];
  const progress = { a: { progress: 12, updatedAt: '2026-10-17' }, b: { progress: 100, updatedAt: '2026-10-16' }, c: { progress: 0, updatedAt: '2026-10-15' } };
  assert.deepEqual(Array.from(experience.filterLibrary(works, progress, 'Reading', '', 'recent'), w => w.id), ['a']);
  assert.deepEqual(Array.from(experience.filterLibrary(works, progress, 'All', '  c  ', 'title'), w => w.id), ['c']);
  assert.deepEqual(Array.from(experience.recentReads(progress), ([id]) => id), ['a']);
  assert.deepEqual(works.map(w => w.id), ['a', 'b', 'c']);
});
test('Async screen results disappear immediately on account changes and stale requests cannot restore them', async () => {
  const { useLoad } = load('src/hooks/useLoad.ts', { react: React, '@/lib/policy': policy });
  const first = deferred(), second = deferred(), oldRefresh = deferred();
  let current, root, refreshCount = 0; const frames = [];
  function Screen({ scope }) {
    current = useLoad(() => scope === 'alice' ? (++refreshCount === 1 ? first.promise : oldRefresh.promise) : second.promise, scope);
    frames.push({ scope, data: current.data, loading: current.loading }); return null;
  }
  await act(async () => { root = create(React.createElement(Screen, { scope: 'alice' })); });
  await act(async () => { first.resolve('Alice’s private library'); });
  assert.equal(current.data, 'Alice’s private library');
  await act(async () => { void current.reload(); });
  await act(async () => { root.update(React.createElement(Screen, { scope: 'bob' })); });
  assert.equal(current.data, null); assert.equal(current.loading, true);
  await act(async () => { oldRefresh.resolve('Late Alice data'); second.resolve('Bob’s library'); });
  assert.equal(current.data, 'Bob’s library');
  assert.ok(frames.filter(frame => frame.scope === 'bob').every(frame => frame.data === null || frame.data === 'Bob’s library'));
  await act(async () => root.unmount());
});
test('Paged feeds isolate accounts, deduplicate pages, and reject late pagination after a switch', async () => {
  const { usePaged } = load('src/hooks/usePaged.ts', { react: React, '@/lib/policy': policy });
  const a = deferred(), b = deferred(), more = deferred();
  let current, root, calls = 0; const frames = [];
  function Screen({ scope }) {
    current = usePaged(() => scope === 'alice' ? (++calls === 1 ? a.promise : more.promise) : b.promise, scope);
    frames.push({ scope, ids: current.items.map(item => item.id) }); return null;
  }
  await act(async () => { root = create(React.createElement(Screen, { scope: 'alice' })); });
  await act(async () => { a.resolve({ items: [{ id: 'a' }], cursor: 'first', hasMore: true }); });
  await act(async () => { void current.more(); void current.more(); });
  assert.equal(calls, 2);
  await act(async () => { root.update(React.createElement(Screen, { scope: 'bob' })); });
  assert.equal(current.items.length, 0);
  await act(async () => { more.resolve({ items: [{ id: 'secret' }], cursor: 'late', hasMore: false }); b.resolve({ items: [{ id: 'b' }, { id: 'b' }], cursor: null, hasMore: false }); });
  assert.deepEqual(Array.from(current.items, item => item.id), ['b']); assert.equal(current.hasMore, false);
  assert.ok(frames.filter(frame => frame.scope === 'bob').every(frame => !frame.ids.includes('a') && !frame.ids.includes('secret')));
  await act(async () => root.unmount());
});
test('Comment creation commits the text and engagement score in one transaction with web-compatible fields', async () => {
  const post = { uid: 'author', likes: [], commentCount: 4 }, writes = [];
  const ref = (...args) => args.filter(value => typeof value === 'string').join('/');
  const social = load('src/lib/social.ts', {
    'firebase/firestore': { doc: ref, collection: ref, getDocs: async () => ({ docs: [] }), getDoc: async key => key.endsWith('creatorFeed/post') ? { exists: () => true, data: () => post } : { exists: () => false }, runTransaction: async (_, callback) => callback({ get: async () => ({ exists: () => true, data: () => post, id: 'post' }), set: (key, value) => writes.push({ kind: 'comment', value }), update: (key, value) => writes.push({ kind: 'post', value }) }) },
    './firebase': { firebase: () => ({ db: {}, auth: { currentUser: { uid: 'reader' } } }) },
    './policy': policy, '@/shared/feedAlgorithm': {}, '@/shared/forYouScore': { calculateForYouScore: value => value.commentCount * 10 },
  });
  await social.addComment('post', { uid: 'reader', displayName: 'Reader', isVerified: true, verifiedType: 'creator' }, '  A lovely chapter.  ', null);
  assert.equal(writes.length, 2); assert.equal(writes[0].value.text, 'A lovely chapter.');
  assert.equal(writes[0].value.uid, 'reader'); assert.equal(writes[0].value.verifiedType, 'creator');
  assert.equal(writes[0].value.parentId, null); assert.equal(writes[1].value.commentCount, 5); assert.deepEqual(Object.keys(writes[1].value), ['commentCount'], 'only the counter moves: ranking fields are server-owned');
  await assert.rejects(social.addComment('post', { uid: 'other' }, 'A comment', null));
  await assert.rejects(social.addComment('post', { uid: 'reader' }, ' '.repeat(3), null));
  await assert.rejects(social.addComment('post', { uid: 'reader' }, 'x'.repeat(501), null), /500/, 'the rules cap comments at 500 characters');
  await assert.rejects(social.addComment('post', { uid: 'reader' }, '', null, { kind: 'gif', url: 'https://evil.example/a.gif' }), 'GIFs only from Tenor');
  await assert.rejects(social.addComment('post', { uid: 'reader' }, '', null, { kind: 'sticker', url: 'https://media.tenor.com/a.gif' }), 'stickers only from Cloudinary');
  assert.equal(writes.length, 2);
  await social.addComment('post', { uid: 'reader', displayName: 'Reader' }, '', null, { kind: 'gif', url: 'https://media1.tenor.com/x.gif', width: 220, height: 160 });
  assert.equal(writes[2].value.text, ''); assert.equal(writes[2].value.media.kind, 'gif', 'a GIF can be the whole comment, like on the website');
});

test('Saved feed views use current originals and cannot resurrect deleted, hidden, adult or blocked posts', async () => {
  const ids = ['fresh', 'deleted', 'hidden', 'adult', 'blocked'];
  const originals = { fresh: { uid: 'creator', content: 'Current caption', likes: [] }, hidden: { uid: 'creator', isHidden: true }, adult: { uid: 'creator', ageRating: 'R' }, blocked: { uid: 'blocked-author' } };
  const ref = (...args) => args.filter(value => typeof value === 'string').join('/');
  const social = load('src/lib/social.ts', {
    'firebase/firestore': { doc: ref, collection: ref, query: value => value, orderBy: () => {}, limit: () => {}, getDocs: async key => key.endsWith('savedPosts') ? { docs: ids.map(id => ({ id, data: () => ({ content: 'Old cached caption' }) })), size: ids.length } : { docs: [{ id: 'blocked-author' }] }, getDoc: async key => { const id = key.split('/').at(-1); const value = key.startsWith('creatorFeed/') ? originals[id] : null; return { id, exists: () => !!value, data: () => value }; } },
    './firebase': { firebase: () => ({ db: {}, auth: { currentUser: { uid: 'reader' } } }) }, './policy': policy,
    '@/shared/feedAlgorithm': { viewerSees: () => true }, '@/shared/forYouScore': {},
  });
  const page = await social.savedFeedPage({ isAdult: false });
  assert.deepEqual(Array.from(page.items, item => item.id), ['fresh']);
  assert.equal(page.items[0].content, 'Current caption');
  assert.equal(page.cursor.id, 'blocked'); assert.equal(page.hasMore, false);
});

test('Following includes followed creators whose posts do not qualify for For you', async () => {
  const rows = [{ id: 'followed', uid: 'creator', forYouEligible: false, likes: [] }, { id: 'stranger', uid: 'other', forYouEligible: true, likes: [] }];
  let reads = 0;
  const data = load('src/lib/data.ts', {
    'firebase/firestore': {
      collection: () => [], orderBy: () => null, limit: () => null, where: (field, op, value) => row => row[field] === value,
      query: (base, ...clauses) => [...base, ...clauses].filter(Boolean),
      getDocs: async clauses => { reads++; const docs = rows.filter(row => clauses.every(test => test(row))).map(row => ({ id: row.id, data: () => row })); return { docs, size: docs.length, empty: docs.length === 0, metadata: { fromCache: false } }; },
    },
    './firebase': { firebase: () => ({ db: {}, auth: { currentUser: { uid: 'reader' } } }) }, './api': {}, './policy': policy,
    './social': { blockedAuthors: async () => new Set(), normalizePost: (raw, id) => ({ ...raw, id }) },
    '@/shared/feedAlgorithm': { viewerSees: (post, uid, following) => following, interleaveFeedAuthors: rows => rows }, './feedPreferences': {},
  });
  const page = await data.feedPage({ following: ['creator'] }, null, 'following');
  assert.deepEqual(Array.from(page.items, item => item.id), ['followed']); assert.equal(reads, 1);
  const empty = await data.feedPage({ following: [] }, null, 'following'); assert.equal(empty.items.length, 0); assert.equal(reads, 1);
});

test('For you and AI Shorts come from the server ranker and page by excluding what was shown', async () => {
  const calls = [];
  const posts = [{ id: 'a', uid: 'c1', likes: [], attachments: [] }, { id: 'b', uid: 'blocked', likes: [], attachments: [] }];
  const data = load('src/lib/data.ts', {
    'firebase/firestore': {},
    './firebase': { firebase: () => ({ db: {}, auth: { currentUser: null } }) },
    './api': { api: async (path, body, authenticated) => { calls.push({ path, body, authenticated }); return { posts, exhausted: false }; } },
    './policy': policy,
    './social': { blockedAuthors: async () => new Set(['blocked']), normalizePost: (raw, id) => ({ ...raw, id }) },
    '@/shared/feedAlgorithm': { viewerSees: () => true, interleaveFeedAuthors: rows => rows },
    './feedPreferences': { feedRequestContext: async () => ({ seen: ['old'], hiddenPosts: [], interests: { features: { 't:anime': 20 }, recent: ['a0'] } }), recordFeedSignal: () => {} },
  });
  const first = await data.feedPage(null, null, 'forYou');
  assert.deepEqual(Array.from(first.items, p => p.id), ['a'], 'blocked authors are still removed on the device');
  assert.equal(calls[0].path, '/api/feed/for-you'); assert.equal(calls[0].authenticated, false, 'signed-out viewers get a feed too');
  assert.equal(calls[0].body.feed, undefined);
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0].body.interests)), { features: { 't:anime': 20 }, recent: ['a0'] }, 'the device taste rides along');
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0].body.seen)), ['old']);
  const second = await data.feedPage(null, first.cursor, 'ai');
  assert.deepEqual(JSON.parse(JSON.stringify(calls[1].body.exclude)), ['a', 'b']); assert.equal(calls[1].body.feed, 'ai');
  assert.equal(second.hasMore, true);
});
