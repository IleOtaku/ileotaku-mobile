const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { load } = require('./test-support.cjs');

test('The Full screen button appears only for horizontal videos, just under the picture', () => {
  const { fullscreenButtonTop } = load('src/lib/feedLayout.ts');
  const card = { width: 390, height: 780 };
  // 16:9 on a phone: the picture is 219 tall and centred, so the button sits 14px below it.
  assert.equal(fullscreenButtonTop(card, 16 / 9), Math.round(390 + 390 / (16 / 9) / 2 + 14));
  // Vertical and square videos never get one.
  assert.equal(fullscreenButtonTop(card, 9 / 16), null);
  assert.equal(fullscreenButtonTop(card, 1), null);
  assert.equal(fullscreenButtonTop(card, 0), null);
  // A wide video that already fills the height (a landscape tablet) doesn't need one.
  assert.equal(fullscreenButtonTop({ width: 1400, height: 700 }, 16 / 9), null);
  // Never pushed down into the caption.
  assert.ok(fullscreenButtonTop({ width: 390, height: 500 }, 1.1) <= 500 * 0.68);
  assert.equal(fullscreenButtonTop({ width: 0, height: 0 }, 2), null);
});

test('Pinch out clears the display, pinch in brings it back, small wobbles do nothing', () => {
  const { pinchDirection } = load('src/hooks/useFeedGestures.ts', { react: { useEffect: () => {}, useRef: v => ({ current: v }) }, 'react-native-gesture-handler': {} });
  assert.equal(pinchDirection(1.2), 'out');
  assert.equal(pinchDirection(0.8), 'in');
  assert.equal(pinchDirection(1.05), null);
  assert.equal(pinchDirection(0.95), null);
  assert.equal(pinchDirection(NaN), null);
  const card = fs.readFileSync('src/components/FeedCard.tsx', 'utf8');
  assert.match(card, /direction === 'out' && !isClear\) \{ setFeedModes\(\{ clear: true \}\)/);
  assert.match(card, /direction === 'in' && isClear\) \{ setFeedModes\(\{ clear: false \}\)/);
  assert.match(card, /onAspect=\{setAspect\} onPinch=\{pinch\}/);
});

test('Full screen stays in the app: same player, landscape frame, sound on', () => {
  const ui = { 'react/jsx-runtime': { jsx: () => null, jsxs: () => null, Fragment: 'f' }, react: {}, 'react-native': { StyleSheet: { create: s => s, absoluteFill: {} } }, '@react-native-community/slider': {}, 'expo-status-bar': {}, 'expo-video': {}, '@expo/vector-icons/Ionicons': {}, '@/lib/messagePresentation': {}, '@/lib/playerControl': {}, '@/lib/theme': { fonts: {} } };
  const { fullscreenFrame, seekSide } = load('src/components/FullscreenVideo.tsx', ui);
  const turned = fullscreenFrame({ width: 400, height: 800 }, 1);
  assert.equal(turned.width, 800); assert.equal(turned.height, 400);
  assert.equal(turned.left, -200); assert.equal(turned.top, 200);
  assert.equal(turned.rotate, '90deg');
  assert.equal(fullscreenFrame({ width: 400, height: 800 }, -1).rotate, '-90deg');
  assert.equal(fullscreenFrame({ width: 800, height: 400 }, 1).rotate, '0deg');
  assert.equal(seekSide(10, 900), -1); assert.equal(seekSide(450, 900), 0); assert.equal(seekSide(880, 900), 1);
  const video = fs.readFileSync('src/components/FeedVideo.tsx', 'utf8');
  assert.doesNotMatch(video, /enterFullscreen/);
  assert.match(video, /fullscreen: \(\) => setFullscreen\(true\)/);
  // The feed's mute doesn't follow the viewer into full screen.
  assert.match(video, /if \(!fullscreen\) player\.muted = muted \|\| !active/);
  const full = fs.readFileSync('src/components/FullscreenVideo.tsx', 'utf8');
  assert.match(full, /\[muted, setMuted\] = useState\(false\)/);
  assert.match(full, /hardwareBackPress/);
});

test('The full-screen picture turns with its frame on Android (a SurfaceView would ignore the rotation)', () => {
  const full = fs.readFileSync('src/components/FullscreenVideo.tsx', 'utf8');
  assert.match(full, /<VideoView[^>]*surfaceType="textureView"/);
});
