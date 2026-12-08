const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./test-support.cjs');
const plain = v => JSON.parse(JSON.stringify(v));

const CLOUD = 'ileotaku';
const lib = () => load('src/lib/videoProject.ts');
const upload = (name, duration = 10) => ({ url: `https://res.cloudinary.com/${CLOUD}/video/upload/v1700000000/creator-feed/u1/${name}.mp4`, publicId: `creator-feed/u1/${name}`, duration, width: 1080, height: 1920, bytes: 1000 });
const source = (name, duration = 10, uploaded = true) => ({ uri: `file:///docs/video-projects/u1/p/${name}.mp4`, name: `${name}.mp4`, size: 1000, mimeType: 'video/mp4', duration, ...(uploaded ? { upload: upload(name, duration) } : {}) });
function project(v, clips) {
  const p = v.newProject('abcdefghijklmnop');
  return { ...p, clips: clips.map(c => ({ ...v.clipFrom(source(c.name, c.duration ?? 10)), ...c.patch })) };
}

test('Timeline maths: speed changes length, offsets add up, locate finds the source second', () => {
  const v = lib();
  const p = project(v, [{ name: 'a', patch: { start: 2, end: 6 } }, { name: 'b', patch: { start: 0, end: 4, speed: 2 } }]);
  assert.equal(v.pieceLength(p.clips[1]), 2);
  assert.equal(v.projectLength(p), 6);
  assert.deepEqual(plain(v.clipOffsets(p)), [0, 4]);
  const at = v.locate(p, 5);
  assert.equal(at.index, 1);
  assert.equal(at.sourceTime, 2, '1s into a 2x clip is 2s of source');
  assert.equal(v.locate(p, 1).sourceTime, 3);
  const rev = { ...p, clips: [{ ...p.clips[0], reverse: true }] };
  assert.equal(v.locate(rev, 1).sourceTime, 5, 'a reversed clip plays from its end');
});

test('Split cuts at the playhead and refuses slivers', () => {
  const v = lib();
  const p = project(v, [{ name: 'a', patch: { start: 0, end: 10, fadeIn: true, fadeOut: true } }]);
  const s = v.splitAt(p, 4);
  assert.equal(s.clips.length, 2);
  assert.deepEqual(plain(s.clips.map(c => [c.start, c.end, c.fadeIn, c.fadeOut])), [[0, 4, true, false], [4, 10, false, true]]);
  assert.notEqual(s.clips[0].id, s.clips[1].id);
  assert.equal(v.splitAt(p, 0.1), p, 'too close to the edge');
  assert.equal(v.projectLength(s), 10, 'splitting never changes the length');
});

test('Trim, move, duplicate, remove and settle keep the project valid', () => {
  const v = lib();
  let p = project(v, [{ name: 'a' }, { name: 'b' }]);
  const t = v.trimClip(p.clips[0], 9.9, 20);
  assert.ok(t.end - t.start >= v.MIN_PIECE_SECONDS - 1e-9 && t.end <= 10);
  p = v.moveClip(p, 0, 1);
  assert.equal(p.clips[0].source.name, 'b.mp4');
  p = v.duplicateClip(p, 0);
  assert.equal(p.clips.length, 3);
  const withText = { ...p, texts: [{ id: 't', text: 'Hi', start: 25, end: 29, position: 'top', style: 'bold', color: '#ffffff', size: 'm', background: false }], cover: 29 };
  const settled = v.settle(v.removeClip(withText, 2));
  assert.equal(settled.texts.length, 0, 'a text now past the end is dropped');
  assert.ok(settled.cover < 20);
});

test('Problems block export with a clear reason', () => {
  const v = lib();
  assert.match(v.projectProblem(v.newProject('abcdefghijklmnop')), /Add a clip/);
  const long = project(v, Array.from({ length: 4 }, (_, i) => ({ name: `c${i}`, duration: 60 })));
  assert.match(v.projectProblem(long), /under 3 minutes/);
  const empty = { ...project(v, [{ name: 'a' }]), texts: [{ id: 't', text: '  ', start: 0, end: 1, position: 'top', style: 'bold', color: '#fff', size: 'm', background: false }] };
  assert.match(v.projectProblem(empty), /empty/);
});

test('Speed, volume and text map to Cloudinary values', () => {
  const v = lib();
  assert.equal(v.accelerate(0.5), -50);
  assert.equal(v.accelerate(2), 100);
  assert.equal(v.accelerate(1.25), 25);
  assert.equal(v.volumeEffect(0), 'e_volume:mute');
  assert.equal(v.volumeEffect(100), '');
  assert.equal(v.volumeEffect(150), 'e_volume:50');
  assert.equal(v.cloudinaryText('Hi, you/me'), 'Hi%252C%20you%252Fme');
});

test('Sound URLs give their public id; anything else is refused', () => {
  const v = lib();
  assert.equal(v.publicIdOf(`https://res.cloudinary.com/${CLOUD}/video/upload/v17/sounds/abc.mp3`, CLOUD), 'sounds/abc');
  assert.equal(v.publicIdOf(`https://res.cloudinary.com/${CLOUD}/video/upload/f_mp3/v17/creator-feed/u/x.mp4`, CLOUD), 'creator-feed/u/x');
  for (const bad of ['http://res.cloudinary.com/ileotaku/video/upload/v1/a.mp3', 'https://evil.com/ileotaku/video/upload/v1/a.mp3', `https://res.cloudinary.com/other/video/upload/v1/a.mp3`, `https://res.cloudinary.com/${CLOUD}/video/upload/v1/../a.mp3`, 'nope'])
    assert.throws(() => v.publicIdOf(bad, CLOUD), /can’t be added/);
});

test('A project compiles to one spliced Cloudinary render with look, text and music', () => {
  const v = lib();
  const p = { ...project(v, [{ name: 'a', patch: { start: 1, end: 5, fadeIn: true } }, { name: 'b', patch: { start: 0, end: 4, speed: 2, volume: 0, reverse: true } }]),
    filter: 'mono', adjust: { brightness: 10, contrast: 0, saturation: 0, vignette: true }, fit: 'blur', cover: 5,
    texts: [{ id: 't', text: 'Episode 1, finally', start: 0, end: 3, position: 'bottom', style: 'comic', color: '#ffd76a', size: 'l', background: true }],
    music: { soundId: 's1', title: 'Theme', url: `https://res.cloudinary.com/${CLOUD}/video/upload/v9/sounds/theme.mp3`, offset: 12, volume: 80 } };
  const out = v.compileProject(p, CLOUD);
  assert.equal(out.duration, 6);
  const url = out.videoUrl;
  assert.ok(url.startsWith(`https://res.cloudinary.com/${CLOUD}/video/upload/so_1,eo_5/c_pad,w_1080,h_1920,b_blurred:400:15/e_fade:400/`), url);
  assert.ok(url.includes('/l_video:creator-feed:u1:b,so_0,eo_4,fl_splice/c_pad,w_1080,h_1920,b_blurred:400:15/e_reverse/e_accelerate:100/e_volume:mute/fl_layer_apply/'), url);
  assert.ok(url.includes('/e_saturation:-100/e_brightness:10/e_vignette:40/'), url);
  assert.ok(url.includes('l_text:Bangers_'), url);
  assert.ok(url.includes('Episode%201%252C%20finally'), url);
  assert.ok(url.includes('fl_layer_apply,g_south,y_307,so_0,eo_3'), url);
  assert.ok(url.includes('/l_audio:sounds:theme,so_12,du_6/e_volume:-20/fl_layer_apply,so_0/'), url);
  assert.ok(url.endsWith('/q_auto:good,f_mp4/v1700000000/creator-feed/u1/a.mp4'), url);
  assert.ok(out.posterUrl.includes('/so_'), out.posterUrl);
  assert.ok(out.posterUrl.endsWith('/v1700000000/creator-feed/u1/b.jpg'), 'the cover comes from the clip under the cover time');
});

test('Export needs every clip uploaded', () => {
  const v = lib();
  const p = project(v, [{ name: 'a' }]);
  p.clips[0].source = source('a', 10, false);
  assert.throws(() => v.compileProject(p, CLOUD), /Upload every clip/);
});
