const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./test-support.cjs');
function fixture() {
  const rows = new Map(), db = {}, auth = { currentUser: { uid: 'viewer' } }, blocked = new Set();
  const key = (...args) => args.filter(x => x !== db).map(x => typeof x === 'string' ? x : x.path).join('/');
  const ref = (...args) => ({ path: key(...args), id: key(...args).split('/').at(-1) });
  const snap = reference => ({ ...reference, exists: () => rows.has(reference.path), data: () => rows.get(reference.path) });
  const firestore = {
    doc: ref, collection: ref, documentId: () => '__id',
    where: (field, op, value) => ({ field, op, value }), orderBy: () => ({}), limit: () => ({}), query: (base, ...clauses) => ({ ...base, clauses }),
    getDoc: async reference => snap(reference), getDocs: async query => {
      const docs = [...rows].filter(([path, row]) => path.startsWith(query.path + '/') && path.split('/').length === query.path.split('/').length + 1 && (query.clauses || []).every(c => !c.field || (c.op === 'in' ? c.value.includes(c.field === '__id' ? path.split('/').at(-1) : row[c.field]) : row[c.field] === c.value))).map(([path]) => snap(ref(path)));
      return { docs, size: docs.length };
    },
    addDoc: async (collection, value) => { const reference = ref(collection, 'comment'); rows.set(reference.path, value); return reference; },
    updateDoc: async (reference, value) => rows.set(reference.path, { ...rows.get(reference.path), ...value }),
    runTransaction: async (_db, fn) => fn({ get: async reference => snap(reference), set: (reference, value) => rows.set(reference.path, value), update: (reference, value) => rows.set(reference.path, { ...rows.get(reference.path), ...value }) }),
  };
  const mocks = { 'firebase/firestore': firestore, './firebase': { firebase: () => ({ db, auth }) },
    './social': { blockedAuthors: async () => blocked, creatorProfile: async uid => ({ profile: blocked.has(uid) ? null : rows.get('users/' + uid) }), normalizePost: (post, id) => ({ ...post, id }) },
    './accountPreferences': { hasPlatinum: profile => profile.isPlatinum === true }, './policy': { isPublicContent: (row, adult) => !row.isDraft && !row.isDeleted && row.status !== 'hidden' && (!row.isAdult || adult) },
  };
  return { rows, auth, blocked, mocks };
}
test('Reading circles honor web visibility, membership, blocking and age gates', async () => {
  const f = fixture(), { activityVisible, followingReaders } = load('src/lib/readingCircle.ts', f.mocks);
  assert.equal(activityVisible({ showReadingActivity: false }, 'viewer'), false);
  assert.equal(activityVisible({ isPlatinum: true, readingActivityVisibility: 'nobody' }, 'viewer'), false);
  assert.equal(activityVisible({ isPlatinum: true, readingActivityVisibility: 'followers', followers: ['viewer'] }, 'viewer'), true);
  assert.equal(activityVisible({ isPlatinum: true, readingActivityVisibility: 'followers', followers: [] }, 'viewer'), false);
  assert.equal(activityVisible({ readingActivityVisibility: 'nobody' }, 'viewer'), true, 'Free account behavior matches the shared web contract');
  for (const id of ['public', 'private', 'blocked', 'adult']) {
    f.rows.set('users/' + id, { uid: id, isPlatinum: id === 'private', readingActivityVisibility: id === 'private' ? 'nobody' : 'everyone' });
    f.rows.set(`users/${id}/readingActivity/current`, { seriesId: id, isReading: true, lastUpdatedAt: '2026-10-23' });
    f.rows.set('publishedSeries/' + id, { isAdult: id === 'adult' });
  }
  f.blocked.add('blocked');
  const list = await followingReaders({ uid: 'viewer', following: ['public', 'private', 'blocked', 'adult'], isAdult: false });
  assert.deepEqual(Array.from(list, row => row.id), ['public']);
});
test('Follower pagination filters blocked/deleted people while advancing beyond a hidden page', async () => {
  const f = fixture(), module = load('src/lib/readingCircle.ts', f.mocks);
  const ids = Array.from({ length: 35 }, (_, i) => 'p' + i);
  f.rows.set('users/creator', { uid: 'creator', followers: ids });
  for (const id of ids) f.rows.set('users/' + id, { displayName: id, isDeleted: id === 'p2' });
  f.blocked.add('p1');
  const page = await module.profilePeople('creator', 'followers', null);
  assert.equal(page.items.length, 28); assert.equal(page.cursor, 'p29'); assert.equal(page.hasMore, true);
  const next = await module.profilePeople('creator', 'followers', page.cursor);
  assert.equal(next.items.length, 5); assert.equal(next.hasMore, false);
  f.blocked.add('creator'); await assert.rejects(module.profilePeople('creator', 'followers', null), /unavailable/);
});
test('Public profile shelves cannot include private collections', async () => {
  const f = fixture(), module = load('src/lib/collections.ts', f.mocks);
  for (const [id, isPublic] of [['public', true], ['private', false]]) f.rows.set('collections/' + id, { uid: 'author', isPublic, updatedAt: '2026-10-23' });
  assert.deepEqual(Array.from(await module.publicCollections('author'), row => row.id), ['public']);
});
test('Fan art excludes drafts and blocked artists; only the tagged story owner can feature it', async () => {
  const f = fixture(), module = load('src/lib/fanArt.ts', f.mocks);
  f.rows.set('publishedSeries/story', { authorId: 'viewer' });
  for (const id of ['public', 'draft', 'blocked']) f.rows.set('creatorFeed/' + id, { uid: id, type: 'fanart', taggedSeriesId: 'story', createdAt: '2026-10-23', isDraft: id === 'draft' });
  f.blocked.add('blocked');
  assert.deepEqual(Array.from(await module.seriesFanArt('story', { uid: 'viewer' }), row => row.id), ['public']);
  await module.featureFanArt('viewer', 'story', 'public', true); assert.equal(f.rows.get('creatorFeed/public').isFeaturedFanArt, true);
  await assert.rejects(module.featureFanArt('viewer', 'another-story', 'public', true), /Only/);
  f.auth.currentUser.uid = 'intruder'; await assert.rejects(module.featureFanArt('intruder', 'story', 'public', false), /Only/);
});
test('Chapter comments use the existing chapter thread and cannot edit another reader’s comment', async () => {
  const f = fixture(), module = load('src/lib/workCommunity.ts', f.mocks), profile = { uid: 'viewer', displayName: 'Reader' };
  await module.postWorkComment('story', profile, 'The ending!', true, undefined, 'chapter1');
  assert.equal(f.rows.has('series/story/comments/comment'), false);
  assert.equal(f.rows.get('series/story/chapters/chapter1/comments/comment').isSpoiler, true);
  await module.changeWorkComment('story', 'comment', 'viewer', 'A correction', 'chapter1');
  assert.equal(f.rows.get('series/story/chapters/chapter1/comments/comment').text, 'A correction');
  f.auth.currentUser.uid = 'other'; await assert.rejects(module.changeWorkComment('story', 'comment', 'other', 'Changed', 'chapter1'), /Only the author/);
});
