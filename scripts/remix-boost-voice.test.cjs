const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./test-support.cjs');

const CLOUD = 'demo';
const plain = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
const remix = load('src/lib/remix.ts');
const voice = load('src/lib/commentVoice.ts');
const { certificateOf, certificateLink } = load('src/lib/certificate.ts');

test('Duet and Stitch follow the website policy: the creator setting wins, else "Prevent downloads" opts out', () => {
  assert.equal(remix.remixAllowed(null), false);
  assert.equal(remix.remixAllowed({}), true);
  assert.equal(remix.remixAllowed({ disableDownloads: true }), false);
  assert.equal(remix.remixAllowed({ disableDownloads: true, creatorSettings: { allowRemix: true } }), true);
  assert.equal(remix.remixAllowed({ creatorSettings: { allowRemix: false } }), false);
  assert.deepEqual(plain(remix.remixRecord('stitch', { id: 'p1', uid: 'u1' })), { type: 'stitch', postId: 'p1', uid: 'u1', handle: null });
  assert.equal(remix.remixCaption('duet', { handle: 'ade', displayName: 'Ade' }), 'Duet with @ade ');
});

test('Recording limits and the stitched window stay inside the original', () => {
  assert.equal(remix.replyLimit('duet', 12.6), 12);
  assert.equal(remix.replyLimit('duet', 400), 60);
  assert.equal(remix.replyLimit('stitch', 12), 30);
  assert.deepEqual(plain(remix.stitchWindow(0, 5, 20)), { start: 0, end: 5, length: 5 });
  assert.deepEqual(plain(remix.stitchWindow(18, 5, 20)), { start: 15, end: 20, length: 5 });
  assert.deepEqual(plain(remix.stitchWindow(0, 9, 3)), { start: 0, end: 3, length: 3 });
});

test('Duet and Stitch compose on the media service from our own videos only', () => {
  const original = `https://res.cloudinary.com/${CLOUD}/video/upload/v1/creatorFeed/abc/clip.mp4`;
  const reply = { url: `https://res.cloudinary.com/${CLOUD}/video/upload/v2/clips/u1/reply.mov`, publicId: 'clips/u1/reply', duration: 8.5, width: 720, height: 1280, bytes: 10 };
  const duet = remix.duetDelivery(original, reply, CLOUD);
  assert.match(duet.videoUrl, /c_pad,w_1080,h_960,g_east/);
  assert.match(duet.videoUrl, /l_video:creatorFeed:abc:clip,so_0,eo_8\.5/);
  assert.match(duet.videoUrl, /\/v2\/clips\/u1\/reply\.mp4$/);
  assert.equal(duet.duration, 8.5);
  const stitch = remix.stitchDelivery(original, { start: 2, end: 5 }, reply, CLOUD);
  assert.match(stitch.videoUrl, /^https:\/\/res\.cloudinary\.com\/demo\/video\/upload\/so_2,eo_5\//);
  assert.match(stitch.videoUrl, /l_video:clips:u1:reply,so_0,eo_8\.5,fl_splice/);
  assert.match(stitch.videoUrl, /\/creatorFeed\/abc\/clip\.mp4$/);
  assert.equal(stitch.duration, 11.5);
  assert.throws(() => remix.duetDelivery('https://example.com/v.mp4', reply, CLOUD));
  assert.throws(() => remix.stitchDelivery('https://example.com/v.mp4', { start: 0, end: 3 }, reply, CLOUD));
});

test('Stitch works on edited originals: the edits stay, only delivery steps are dropped', () => {
  // A clip published from the editor: trimmed, filled and text-overlaid before the version.
  const edited = `https://res.cloudinary.com/${CLOUD}/video/upload/so_1,eo_9/c_fill,w_1080,h_1920,g_auto/l_text:Arial_60:Hi%252C%20there/fl_layer_apply,g_south/q_auto:good,f_mp4/v7/clips/u2/take.mp4`;
  assert.deepEqual(plain(remix.editChain(edited, CLOUD)), ['so_1,eo_9', 'c_fill,w_1080,h_1920,g_auto', 'l_text:Arial_60:Hi%252C%20there', 'fl_layer_apply,g_south']);
  assert.deepEqual(plain(remix.editChain(`https://res.cloudinary.com/${CLOUD}/video/upload/v1/a/b.mp4`, CLOUD)), []);
  const reply = { url: `https://res.cloudinary.com/${CLOUD}/video/upload/v2/clips/u1/reply.mov`, publicId: 'clips/u1/reply', duration: 4, width: 720, height: 1280, bytes: 10 };
  const stitch = remix.stitchDelivery(edited, { start: 2, end: 5 }, reply, CLOUD);
  assert.match(stitch.videoUrl, /^https:\/\/res\.cloudinary\.com\/demo\/video\/upload\/so_1,eo_9\/c_fill,w_1080,h_1920,g_auto\/l_text:Arial_60:Hi%252C%20there\/fl_layer_apply,g_south\/so_2,eo_5\//);
  assert.match(stitch.videoUrl, /\/q_auto:good,f_mp4\/clips\/u2\/take\.mp4$/);
  assert.equal(stitch.videoUrl.match(/q_auto:good,f_mp4/g).length, 1);
  const frames = remix.stitchFrames(edited, CLOUD, 8, 4);
  assert.equal(frames.length, 4);
  assert.match(frames[2], /\/so_4\/c_fill,w_120,h_214,g_auto\/q_auto,f_jpg\/clips\/u2\/take\.jpg$/);
  assert.throws(() => remix.editChain('https://res.cloudinary.com/other/video/upload/v1/a.mp4', CLOUD));
});

test('Comment voice notes use the website waveform (≤64 levels, 0–1) and play back on the app scale', () => {
  const levels = Array.from({ length: 200 }, (_, i) => i % 101);
  const wave = voice.commentWaveform(levels);
  assert.equal(wave.length, 64);
  assert.ok(wave.every(v => v >= 0 && v <= 1));
  assert.deepEqual(plain(voice.commentWaveform([0, 50, 150, NaN])), [0, 0.5, 1]);
  assert.deepEqual(plain(voice.playerWaveform([0, 0.5, 1])), [0, 50, 100]);
  assert.deepEqual(plain(voice.playerWaveform([10, 80])), [10, 80]);
  assert.equal(voice.playerWaveform([]), undefined);
});

test('Copyright certificates appear only once a work has been issued one', () => {
  assert.equal(certificateOf({ title: 'Draft', certId: '', registrationNumber: '', issuedAt: '' }), null);
  const cert = certificateOf({ title: 'Ọ̀run', certId: 'c 1', registrationNumber: 'ILO-1', issuedAt: '2026-11-03T10:00:00.000Z', authorName: ' Ade ' });
  assert.equal(cert.registrationNumber, 'ILO-1');
  assert.equal(cert.authorName, 'Ade');
  assert.match(cert.issuedLabel, /2026/);
  assert.equal(certificateLink('c 1'), 'https://ileotaku.com/creator/certificate/c%201');
});

test('Boosts: only live tiers count, and buying one goes through the server', async () => {
  const calls = [];
  const tools = load('src/lib/postTools.ts', {
    'firebase/firestore': {}, 'expo-file-system': { File: class {}, Paths: {} }, 'expo-media-library': {}, 'expo-sharing': {},
    'react-native': { Platform: { OS: 'android' } }, './firebase': { firebase: () => ({ db: {} }) }, './policy': { safeMediaUrl: () => null },
    './api': { api: async (path, body) => { calls.push([path, body]); return { success: true, balance: 40 }; } },
    '@/shared/boostConfig': load('src/shared/boostConfig.ts'),
  });
  const now = Date.parse('2026-12-14T12:00:00Z');
  assert.equal(tools.activeBoost({ boostLevel: 0 }, now), null);
  assert.equal(tools.activeBoost({ boostLevel: 2, boostExpiresAt: '2026-12-14T11:00:00Z' }, now), null);
  assert.deepEqual(plain(tools.activeBoost({ boostLevel: 2, boostExpiresAt: '2026-12-15T11:00:00Z' }, now)), { level: 2, until: '2026-12-15T11:00:00Z' });
  assert.deepEqual(plain(await tools.boostPost('p1', 1)), { success: true, balance: 40 });
  assert.deepEqual(plain(calls), [['/api/coins/boost', { postId: 'p1', level: 1 }]]);
  await assert.rejects(tools.boostPost('p1', 9), /Choose a boost/);
});
