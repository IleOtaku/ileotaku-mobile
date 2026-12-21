const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { load } = require('./test-support.cjs');

const plain = (value) => JSON.parse(JSON.stringify(value));
const safeMediaUrl = (url) => (typeof url === 'string' && url.startsWith('https://') ? url : null);
function tools(store = new Map()) {
  const writes = [];
  return {
    writes,
    module: load('src/lib/postTools.ts', {
      'firebase/firestore': {
        doc: (_db, ...path) => ({ path: path.join('/') }),
        getDoc: async (ref) => ({ data: () => store.get(ref.path) }),
        updateDoc: async (ref, value) => { writes.push([ref.path, value]); },
        arrayRemove: (value) => ({ remove: value }),
      },
      'expo-file-system': { File: class {}, Paths: {} },
      'expo-media-library': { Asset: {}, requestPermissionsAsync: async () => ({ granted: true }) },
      'expo-sharing': {},
      'react-native': { Platform: { OS: 'android', Version: 34 } },
      './firebase': { firebase: () => ({ db: {} }) },
      './policy': { safeMediaUrl },
      './api': { api: async () => ({}) },
      '@/shared/boostConfig': load('src/shared/boostConfig.ts'),
    }),
  };
}
const post = (over = {}) => ({ id: 'p1', uid: 'author', attachments: [], likes: [], commentCount: 0, viewCount: 0, watchTime: 0, ...over });

test('Saving and stickers follow the website: creators can turn downloads off, paid media never saves, and the mark names the creator', () => {
  const { canDownloadPost, watermarkedUrl } = tools().module;
  const clip = 'https://res.cloudinary.com/demo/video/upload/v1/clips/a.mp4';
  assert.equal(canDownloadPost(post({ videoUrl: clip }), 'viewer'), true);
  assert.equal(canDownloadPost(post({ videoUrl: clip, disableDownloads: true }), 'viewer'), false, 'downloads off');
  assert.equal(canDownloadPost(post({ videoUrl: clip, disableDownloads: true }), 'author'), true, 'the creator can always save their own');
  assert.equal(canDownloadPost(post({ videoUrl: clip, paidMedia: true }), 'author'), false, 'paid parts never save');
  assert.equal(canDownloadPost(post({ content: 'text only' }), 'viewer'), false, 'nothing to save');
  const marked = watermarkedUrl(clip, 'ada.l');
  assert.match(marked, /\/video\/upload\/l_text:Arial_34_bold:IleOtaku%20%40ada\.l,co_white,o_80\/fl_layer_apply,g_south_east,x_24,y_28\/v1\/clips\/a\.mp4$/);
  assert.match(watermarkedUrl('https://res.cloudinary.com/demo/image/upload/p.jpg'), /image\/upload\/l_text:Arial_34_bold:IleOtaku,/);
  assert.equal(watermarkedUrl('https://cdn.example.com/a.mp4', 'x'), 'https://cdn.example.com/a.mp4', 'media off Cloudinary is left alone');

  const stickers = load('src/shared/postStickers.ts');
  assert.match(stickers.gifStickerFromVideoUrl(clip, 99, 10), /so_7,eo_10\/.*\.gif$/, 'a GIF sticker never runs past the end');
  assert.match(stickers.stillStickerFromVideoUrl(clip, 2.26), /so_2\.3\/.*\.png$/);
  assert.equal(stickers.stickerFromImageUrl('https://example.com/p.jpg'), null);
});

test('Post analytics match the website’s maths and pins respect the three-post limit', async () => {
  const { module, writes } = tools(new Map([['users/full', { pinnedPosts: ['a', 'b', 'c'] }], ['users/one', { pinnedPosts: ['a'] }]]));
  const a = module.postAnalytics(post({ videoUrl: 'https://x/v.mp4', viewCount: 10, likes: ['u1', 'u2'], commentCount: 1, shareCount: 1, watchTime: 50, completedViews: 4, giftCoins: 30 }));
  assert.equal(a.viewers, 10);
  assert.equal(a.engagementRate, 0.4);
  assert.equal(a.avgWatchSeconds, 5);
  assert.equal(a.completionRate, 0.4);
  assert.equal(a.tips, 30);
  assert.equal(module.postAnalytics(post({ likes: ['u1', 'u2', 'u3'] })).viewers, 3, 'never fewer viewers than likes');
  assert.equal(module.postAnalytics(post({ attachments: ['https://x/p.jpg'] })).avgWatchSeconds, null, 'photos have no watch time');
  await assert.rejects(module.pinPost('full', 'd'), /only pin 3/);
  await module.pinPost('one', 'a');
  assert.equal(writes.length, 0, 'pinning twice changes nothing');
  await module.pinPost('one', 'b');
  assert.deepEqual(plain(writes.at(-1)), ['users/one', { pinnedPosts: ['a', 'b'] }]);
  await module.unpinPost('one', 'a');
  assert.deepEqual(plain(writes.at(-1)), ['users/one', { pinnedPosts: { remove: 'a' } }]);
});

test('Clear display and auto scroll are shared feed modes that only announce real changes', () => {
  const sent = [];
  const modes = load('src/lib/feedModes.ts', { react: React, 'react-native': { DeviceEventEmitter: { emit: (_name, value) => sent.push(value), addListener: () => ({ remove() {} }) } } });
  assert.deepEqual(plain(modes.getFeedModes()), { clear: false, autoScroll: false });
  modes.setFeedModes({ clear: true });
  modes.setFeedModes({ clear: true });
  modes.setFeedModes({ autoScroll: true });
  assert.deepEqual(plain(sent), [{ clear: true, autoScroll: false }, { clear: true, autoScroll: true }]);
});

test('Feed gestures: hold for options, hold an edge of a video for 2×, swipe left for the profile', () => {
  const made = {};
  const calls = [];
  const hook = load('src/hooks/useFeedGestures.ts', {
    react: { useRef: (value) => ({ current: value }), useEffect: (run) => run() },
    'react-native-gesture-handler': {
      useTapGesture: (config) => { made[config.numberOfTaps === 2 ? 'double' : 'tap'] = config; return config; },
      useLongPressGesture: (config) => { made.hold = config; return config; },
      usePanGesture: (config) => { made.pan = config; return config; },
      usePinchGesture: (config) => { made.pinch = config; return config; },
      useExclusiveGestures: (...items) => items,
      useCompetingGestures: (...items) => items,
    },
  }).useFeedGestures;
  const g = hook({ onTap: () => calls.push('tap'), onDoubleTap: (at) => calls.push(`like@${at.x},${at.y}`), onHold: () => calls.push('options'), onHoldEdge: () => calls.push('2x'), onHoldEnd: () => calls.push('1x'), onSwipeLeft: () => calls.push('profile'), edgeBoost: true });
  g.onLayout({ nativeEvent: { layout: { width: 400 } } });
  made.hold.onActivate({ x: 200 }); made.hold.onFinalize();
  made.hold.onActivate({ x: 20 }); made.hold.onFinalize();
  made.hold.onActivate({ x: 380 }); made.hold.onFinalize();
  made.pan.onDeactivate({ translationX: -40, translationY: 0 });
  made.pan.onDeactivate({ translationX: -120, translationY: 80 });
  made.pan.onDeactivate({ translationX: -120, translationY: 10 });
  made.tap.onActivate(); made.double.onActivate({ x: 120, y: 300 });
  assert.deepEqual(calls, ['options', '2x', '1x', '2x', '1x', 'profile', 'tap', 'like@120,300']);
  assert.deepEqual(plain(made.pan.failOffsetY), [-18, 18], 'vertical drags stay with the feed');
  assert.equal(made.tap.maxDuration < made.hold.minDuration, true, 'a hold is never also a tap');
  hook({ onTap() {}, onDoubleTap() {}, onHold() {}, onSwipeLeft() {}, swipe: false });
  assert.equal(made.pan.enabled, false, 'photo carousels keep horizontal swipes for photos');
  assert.equal(made.pinch.enabled, false, 'no pinch handler, no pinch gesture');
  // Pinch fires once per gesture: out (clear display) as the fingers spread, never twice.
  const pinches = [];
  hook({ onTap() {}, onDoubleTap() {}, onHold() {}, onSwipeLeft() {}, onPinch: (d) => pinches.push(d) });
  made.pinch.onBegin(); made.pinch.onUpdate({ scale: 1.05 }); made.pinch.onUpdate({ scale: 1.3 }); made.pinch.onUpdate({ scale: 1.6 });
  made.pinch.onBegin(); made.pinch.onUpdate({ scale: 0.7 });
  assert.deepEqual(pinches, ['out', 'in']);
});

test('“Your For You” lists learned topics strongest first, and “show less” drops one', async () => {
  const disk = new Map();
  const storage = { getItem: async (k) => disk.get(k) ?? null, setItem: async (k, v) => { disk.set(k, v); } };
  const lib = load('src/lib/feedPreferences.ts', { '@react-native-async-storage/async-storage': { default: storage, __esModule: true }, '@/shared/feedFeatures': load('src/shared/feedFeatures.ts') });
  const clip = { id: 'v1', uid: 'maker', hashtags: ['afrobeats', 'dance'], soundId: 's1', mediaType: 'video' };
  for (let i = 0; i < 3; i++) lib.recordFeedSignal('me', { ...clip, id: `v${i}` }, 'like');
  lib.recordFeedSignal('me', { id: 'x', uid: 'other', hashtags: ['anime'] }, 'like');
  const top = await lib.topInterests('me', 6);
  assert.equal(top.tags[0], 'afrobeats');
  assert.ok(top.tags.includes('anime'));
  assert.equal(top.creators[0], 'maker', 'the creator you liked most comes first');
  await lib.forgetInterest('me', 't:anime');
  assert.equal((await lib.topInterests('me', 6)).tags.includes('anime'), false);
  await lib.forgetInterest('me', 'not a key');
});

test('AI Shorts series: parts in order, signed-out viewing, progress only when signed in', async () => {
  const calls = [];
  let currentUser = null;
  const series = load('src/lib/shortSeries.ts', {
    './api': { api: async (path, body, authenticated = true) => { calls.push({ path, body, authenticated }); if (path.endsWith('/continue')) return { items: [{ seriesId: 's1', nextPart: 2 }] }; if (body?.action === 'progress') return { viewer: { watched: [body.part] } }; if (body?.action) return { following: body.action === 'follow' }; return { series: [] }; } },
    './config': { firebaseReady: true },
    './firebase': { firebase: () => ({ auth: { currentUser } }) },
  });
  assert.equal(series.partLabel(3, 7), 'Part 3 of 7');
  assert.equal(series.partLabel(3, 2), 'Part 3', 'a stale total never reads "Part 3 of 2"');
  assert.equal(series.partLabel(null), '');
  assert.equal(series.partDuration(75), '1:15');
  const ordered = series.seriesPosts({ parts: [{ postId: 'b', part: 1 }, { postId: 'gone', part: 2 }, { postId: 'a', part: 3 }], posts: [{ id: 'a' }, { id: 'b' }] });
  assert.deepEqual(plain(ordered), [{ id: 'b', seriesPart: 1 }, { id: 'a', seriesPart: 3 }], 'player follows the server order and skips parts it did not send');

  await series.seriesDetail('s1');
  assert.deepEqual(plain(calls.at(-1)), { path: '/api/series/s1', authenticated: false }, 'signed out viewers can still watch');
  assert.equal(await series.markPartWatched('s1', 2), null);
  assert.deepEqual(plain(await series.continueWatching()), []);
  assert.equal(calls.length, 1, 'no progress or continue calls signed out');
  await assert.rejects(series.seriesDetail('../admin'), /isn’t valid/, 'a bad link rejects instead of throwing inside a render effect');

  currentUser = { uid: 'viewer' };
  await series.seriesDetail('s1');
  assert.equal(calls.at(-1).authenticated, true, 'signed in: the server returns your progress and follow state');
  assert.deepEqual(plain(await series.markPartWatched('s1', 2)), { watched: [2] });
  assert.equal(await series.markPartWatched('s1', 0), null);
  assert.equal(await series.followSeries('s1', true), true);
  assert.equal((await series.continueWatching())[0].nextPart, 2);
});
