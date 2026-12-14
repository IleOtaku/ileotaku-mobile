const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./test-support.cjs');
const plain = v => JSON.parse(JSON.stringify(v));

const policy = load('src/lib/policy.ts');
const lib = load('src/lib/paidParts.ts', { './config': { API_ORIGIN: 'https://ileotaku.com' }, './policy': policy });

test('Only a priced part with its public video removed gets the locked card', () => {
  assert.equal(lib.paidPart({ id: 'p1', videoUrl: 'https://res.cloudinary.com/x/video/upload/a.mp4' }), null, 'normal video posts play as before');
  assert.equal(lib.paidPart({ id: 'p1', paidMedia: true, videoUrl: 'https://res.cloudinary.com/x/video/upload/a.mp4' }), null, 'a part that still has a public link plays');
  assert.deepEqual(plain(lib.paidPart({ id: 'p1', paidMedia: true, paidCoins: 4, seriesId: 's_1', seriesPart: 3 })), { postId: 'p1', seriesId: 's_1', part: 3, coins: 4 });
});

test('Bad series ids, parts and prices are not trusted', () => {
  assert.deepEqual(plain(lib.paidPart({ id: 'p2', paidMedia: true, paidCoins: -2, seriesId: '../admin', seriesPart: 1.5 })), { postId: 'p2', seriesId: null, part: null, coins: 0 });
  assert.equal(lib.paidPartPrice(1), '1 coin');
  assert.equal(lib.paidPartPrice(12), '12 coins');
  assert.equal(lib.paidPartPrice(0), 'Free with an account');
});

test('The card links to the website series player at that part, or the post', () => {
  assert.equal(lib.paidPartLink({ postId: 'p1', seriesId: 's_1', part: 3, coins: 4 }), 'https://ileotaku.com/feed/series/s_1?part=3');
  assert.equal(lib.paidPartLink({ postId: 'p1', seriesId: 's_1', part: null, coins: 4 }), 'https://ileotaku.com/feed/series/s_1');
  assert.equal(lib.paidPartLink({ postId: 'p 1', seriesId: null, part: null, coins: 0 }), 'https://ileotaku.com/feed/p%201');
});
