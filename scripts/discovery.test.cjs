const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./test-support.cjs');
const plain = v => JSON.parse(JSON.stringify(v));

const policy = load('src/lib/policy.ts');
function discovery(fs = {}) {
  return load('src/lib/discovery.ts', {
    'firebase/firestore': fs, './firebase': { firebase: () => ({ db: {} }) }, './policy': policy,
    './social': { normalizePost: (data, id) => ({ ...data, id, likes: data.likes ?? [], attachments: data.attachments ?? [], commentCount: data.commentCount ?? 0 }) },
  });
}

test('Captions split into tappable #tags and @mentions, but not emails', () => {
  const lib = discovery();
  assert.deepEqual(plain(lib.captionParts('New ep! #Manga with @zami_1 — mail me a@b.com')), [
    { kind: 'text', value: 'New ep! ' }, { kind: 'tag', value: 'Manga' }, { kind: 'text', value: ' with ' },
    { kind: 'mention', value: 'zami_1' }, { kind: 'text', value: ' — mail me a@b.com' },
  ]);
  assert.equal(lib.normalTag('#Manga'), 'manga');
});

test('Hashtag pages rank fresh, busy posts first and hide drafts', async () => {
  const now = Date.parse('2026-12-08T12:00:00Z');
  const rows = [
    { id: 'old', createdAt: '2026-11-01T00:00:00Z', likes: ['a', 'b', 'c'], commentCount: 9 },
    { id: 'new', createdAt: '2026-12-08T11:00:00Z', likes: ['a'], commentCount: 1 },
    { id: 'draft', createdAt: '2026-12-08T11:30:00Z', likes: [], commentCount: 0, isDraft: true },
  ];
  const calls = [];
  const lib = discovery({ collection: (_db, name) => name, where: (...a) => { calls.push(a); return a; }, limit: n => n, query: (...a) => a, getDocs: async () => ({ docs: rows.map(r => ({ id: r.id, data: () => r })) }) });
  assert.ok(lib.hashtagHotness(rows[1], now) > lib.hashtagHotness(rows[0], now));
  const realNow = Date.now; Date.now = () => now;
  try { assert.deepEqual((await lib.postsWithTag('#Manga')).map(p => p.id), ['new', 'old']); } finally { Date.now = realNow; }
  assert.deepEqual(plain(calls[0]), ['hashtags', 'array-contains', 'manga'], 'the tag is looked up lowercased');
});

test('Sound pages list most-viewed first; tiles get a photo or a Cloudinary video frame', () => {
  const lib = discovery();
  assert.deepEqual(plain(lib.sortByViews([{ id: 'a', viewCount: 3, createdAt: '1' }, { id: 'b', viewCount: 9, createdAt: '1' }]).map(p => p.id)), ['b', 'a']);
  assert.equal(lib.postThumbnail({ attachments: ['https://img.example/p.jpg'], videoUrl: undefined }), 'https://img.example/p.jpg');
  assert.equal(lib.postThumbnail({ attachments: [], videoUrl: 'https://res.cloudinary.com/x/video/upload/v1/feed/clip.mp4' }), 'https://res.cloudinary.com/x/video/upload/so_0.5,w_360,h_640,c_fill,q_auto/v1/feed/clip.jpg');
  assert.equal(lib.postThumbnail({ attachments: ['http://insecure/p.jpg'], videoUrl: undefined }), undefined, 'only https media is shown');
});

test('Following a tag moves the follower count in the same batch', async () => {
  const ops = [];
  const lib = discovery({ doc: (_db, ...path) => path.join('/'), increment: n => ({ inc: n }), writeBatch: () => ({ set: (ref, data) => ops.push(['set', ref, data]), delete: ref => ops.push(['delete', ref]), commit: async () => ops.push(['commit']) }) });
  await lib.setTagFollow('me', '#Anime', true);
  assert.equal(ops[0][1], 'users/me/followedTags/anime');
  assert.deepEqual(plain(ops[1]), ['set', 'tags/anime', { tag: 'anime', followCount: { inc: 1 } }]);
  assert.deepEqual(ops.at(-1), ['commit']);
});

const oba = load('src/shared/oba.ts');
const members = load('src/lib/members.ts', { 'firebase/firestore': {}, './api': {}, './firebase': {}, '@/shared/oba': oba });
test('Credits: the allowance lifts to the tier, and staff get no meter', () => {
  assert.deepEqual(plain(members.creditsFrom(undefined, 300)), { allowance: 300, used: 0, left: 300 });
  assert.deepEqual(plain(members.creditsFrom({ allowance: 300, used: 120 }, 1000)), { allowance: 1000, used: 120, left: 880 }, 'an Oba upgrade mid-month lifts the allowance');
  assert.deepEqual(plain(members.creditsFrom({ used: 400 }, 300)), { allowance: 300, used: 400, left: 0 });
  const future = '2999-01-01T00:00:00Z';
  assert.equal(members.hasPaidPlatinum({ isPlatinum: true, platinumUntil: future }), true);
  assert.equal(members.hasPaidPlatinum({ isPlatinum: true, platinumUntil: future, isFounder: true }), false);
  assert.equal(members.hasPaidPlatinum({ obaUntil: future }), true);
  assert.equal(members.referralLink('IOAB12'), 'https://ileotaku.com/join?ref=IOAB12');
});

function deletion(providers, { googleToken = 'g-token', email = 'r@example.com' } = {}) {
  const steps = [];
  const user = { uid: 'u1', email, providerData: providers.map(providerId => ({ providerId })), getIdToken: async force => { steps.push(['token', force]); return 't'; } };
  const lib = load('src/lib/accountDeletion.ts', {
    'firebase/auth': { EmailAuthProvider: { credential: (e, p) => ({ e, p }) }, GoogleAuthProvider: { credential: t => ({ t }) }, reauthenticateWithCredential: async (_u, cred) => steps.push(['reauth', cred]) },
    './api': { api: async (path, body) => { steps.push(['api', path, body]); return { status: 'requested', dueAt: '2027-01-07T00:00:00Z' }; } },
    './firebase': { firebase: () => ({ auth: { currentUser: user } }) },
    './googleIdentity': { googleIdToken: async () => googleToken },
    './appleAuth': { reauthenticateApple: async uid => { steps.push(['apple', uid]); return 'apple-code'; } },
  });
  return { lib, steps };
}
test('Deleting an account proves identity first, then files a native request', async () => {
  const { lib, steps } = deletion(['password']);
  await assert.rejects(lib.requestAccountDeletion('u1', ''), /password/);
  await assert.rejects(lib.requestAccountDeletion('someone-else', 'pw'), /Sign in again/);
  assert.equal((await lib.requestAccountDeletion('u1', 'pw')).status, 'requested');
  assert.deepEqual(plain(steps.map(s => s[0])), ['reauth', 'token', 'api']);
  assert.deepEqual(plain(steps[0][1]), { e: 'r@example.com', p: 'pw' });
  assert.deepEqual(plain(steps[1]), ['token', true], 'a fresh token carries the new sign-in time');
  assert.deepEqual(plain(steps[2][2]), { confirmation: 'DELETE', source: 'native' });
});
test('A cancelled Google check files nothing, and Apple sends its authorization code', async () => {
  const google = deletion(['google.com'], { googleToken: null });
  await assert.rejects(google.lib.requestAccountDeletion('u1'), /cancelled/);
  assert.equal(google.steps.length, 0);
  const apple = deletion(['apple.com']);
  await apple.lib.requestAccountDeletion('u1');
  assert.deepEqual(plain(apple.steps.at(-1)[2]), { confirmation: 'DELETE', source: 'native', appleAuthorizationCode: 'apple-code' });
});

test('Animations resume where you left off, but not at the credits or the first seconds', () => {
  const lib = load('src/lib/animationLibrary.ts', { react: require('react'), 'firebase/firestore': {}, './firebase': {} });
  assert.equal(lib.isFinished(1110, 1200), true, '92.5% is finished');
  assert.equal(lib.isFinished(1000, 1200, 990), true, 'reaching the credits is finished');
  assert.equal(lib.isFinished(500, 1200), false);
  assert.equal(lib.resumeAt({ p: 300, d: 1200, at: 1 }), 300);
  assert.equal(lib.resumeAt({ p: 5, d: 1200, at: 1 }), 0, 'barely started: from the top');
  assert.equal(lib.resumeAt({ p: 1190, d: 1200, at: 1 }), 0, 'seconds from the end: from the top');
  assert.equal(lib.resumeAt({ p: 600, d: 1200, at: 1, done: true }), 0);
  assert.equal(lib.resumeAt(undefined), 0);
});

test('Paid series parts have no public video, so their tile uses the saved cover', () => {
  const lib = discovery();
  assert.equal(lib.postThumbnail({ attachments: [], videoUrl: undefined, videoCoverUrl: 'https://res.cloudinary.com/x/image/upload/paid-covers/u/p.jpg' }), 'https://res.cloudinary.com/x/image/upload/paid-covers/u/p.jpg');
  assert.equal(lib.postThumbnail({ attachments: [], videoUrl: undefined, videoCoverUrl: 'http://insecure/c.jpg' }), undefined);
});
