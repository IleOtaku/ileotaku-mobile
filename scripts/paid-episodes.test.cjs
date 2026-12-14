const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { load } = require('./test-support.cjs');

const calls = [];
const paid = load('src/lib/paidEpisodes.ts', {
  './api': { api: async (...args) => { calls.push(args); return args[0] === '/api/animation/playback' ? { playback: { hls: null, file: 'https://api.cloudinary.com/v1_1/demo/video/download?sig=1' } } : { success: true }; } },
  './policy': load('src/lib/policy.ts'),
});

test('Viewers play the stream the website sends, preferring HLS, falling back to older video links', () => {
  assert.equal(paid.episodeSource({ playback: { hls: 'https://res.cloudinary.com/d/video/upload/sp_auto/a.m3u8', file: 'https://res.cloudinary.com/d/video/upload/q_auto/a.mp4' } }), 'https://res.cloudinary.com/d/video/upload/sp_auto/a.m3u8');
  assert.equal(paid.episodeSource({ playback: { hls: null, file: 'https://res.cloudinary.com/d/video/upload/q_auto/a.mp4' } }), 'https://res.cloudinary.com/d/video/upload/q_auto/a.mp4');
  assert.equal(paid.episodeSource({ videoUrl: 'https://res.cloudinary.com/d/video/upload/a.mp4' }), 'https://res.cloudinary.com/d/video/upload/a.mp4', 'older servers');
  assert.equal(paid.episodeSource({ playback: { hls: 'javascript:alert(1)', file: 'http://insecure/a.mp4' } }), undefined, 'only https');
  assert.equal(paid.episodeSource({ playback: null }), undefined);
});

test('Locked paid episodes show the unlock card; unlocked ones ask for a signed link', () => {
  assert.equal(paid.episodeLocked({ price: 5, access: 'locked' }), true);
  for (const access of ['free', 'owner', 'unlocked', 'complimentary']) assert.equal(paid.episodeLocked({ price: 5, access }), false, access);
  assert.equal(paid.episodeLocked({ price: 0, access: 'locked' }), false, 'a free episode is never locked');
  assert.equal(paid.needsSignedLink({ protected: true, playback: null, price: 5, access: 'unlocked' }), true);
  assert.equal(paid.needsSignedLink({ protected: true, playback: null, price: 5, access: 'locked' }), false, 'locked: unlock first');
  assert.equal(paid.needsSignedLink({ protected: false, playback: { hls: null, file: 'https://x/a.mp4' } }), false);
  assert.equal(paid.coinsLabel(1), '1 coin');
  assert.equal(paid.coinsLabel(4), '4 coins');
});

test('Signed links and unlocks go to the website; the price is never sent', async () => {
  calls.length = 0;
  assert.match(await paid.paidEpisodeLink('s1', 'e2'), /^https:\/\/api\.cloudinary\.com\//);
  await paid.unlockEpisode('s1', 'e2', 'credits');
  assert.equal(JSON.stringify(calls.map((c) => [c[0], c[1]])), JSON.stringify([
    ['/api/animation/playback', { seriesId: 's1', episodeId: 'e2' }],
    ['/api/animation/unlock', { seriesId: 's1', episodeId: 'e2', method: 'credits' }],
  ]));
});

test('The episode screen uses the stream, gates paid episodes and keeps store builds out of purchases', () => {
  const screen = fs.readFileSync('src/app/animation/[id].tsx', 'utf8');
  assert.doesNotMatch(screen, /safeMediaUrl\(episode\?\.videoUrl\)/, 'videoUrl is stripped for viewers');
  assert.match(screen, /<EpisodeUnlock /);
  assert.match(screen, /paidEpisodeLink\(/);
  const card = fs.readFileSync('src/components/animation/EpisodeUnlock.tsx', 'utf8');
  assert.match(card, /storeDistribution \?/);
});
