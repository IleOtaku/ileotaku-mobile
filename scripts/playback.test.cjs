const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { act, create } = require('react-test-renderer');
const { load } = require('./test-support.cjs');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
function harness(autoplay = true) {
  const events = {},
    seeking = [],
    gestures = [];
  const player = {
    duration: 90,
    currentTime: 0,
    muted: true,
    playbackRate: 1,
    plays: 0,
    pauses: 0,
    play() {
      this.plays++;
    },
    pause() {
      this.pauses++;
    },
    addListener(name, callback) {
      events[name] = callback;
      return { remove: () => delete events[name] };
    },
    replaceAsync: async () => {},
  };
  const mocks = {
    react: React,
    'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': {
      DeviceEventEmitter: { addListener(name, callback) { events[name] = callback; return { remove: () => delete events[name] }; } },
      View: 'View',
      Text: 'Text',
      Pressable: 'Pressable',
      ActivityIndicator: 'Busy',
      StyleSheet: { create: (value) => value },
    },
    '@react-native-community/slider': { __esModule: true, default: 'Slider' },
    'react-native-safe-area-context': {
      useSafeAreaInsets: () => ({ bottom: 20 }),
    },
    'expo-video': { useVideoPlayer: () => player, VideoView: 'Video' },
    'react-native-gesture-handler': {
      GestureDetector: 'Detector',
      useTapGesture: (config) => {
        gestures.push(config);
        return config;
      },
      useExclusiveGestures: (...items) => items,
    },
    '@/hooks/useFeedGestures': load('src/hooks/useFeedGestures.ts', {
      react: React,
      'react-native-gesture-handler': {
        useTapGesture: (config) => { gestures.push(config); return config; },
        useLongPressGesture: (config) => { gestures.push(config); return config; },
        usePanGesture: (config) => { gestures.push(config); return config; },
        usePinchGesture: (config) => config,
        useExclusiveGestures: (...items) => items,
        useCompetingGestures: (...items) => items,
      },
    }),
    '@/providers/Experience': {
      useExperience: () => ({ preferences: { autoplay }, haptic: () => {} }),
    },
    '@expo/vector-icons/Ionicons': { __esModule: true, default: 'Icon' },
    '@/lib/messagePresentation': { clock: (seconds) => `${seconds}` },
    '@/lib/theme': load('src/lib/theme.ts'),
    './Motion': { MotionPressable: 'Button' },
    './FullscreenVideo': { FullscreenVideo: 'FullscreenVideo' },
  };
  return {
    Component: load('src/components/FeedVideo.tsx', mocks).FeedVideo,
    player,
    events,
    seeking,
    gestures,
    props: {
      url: 'https://example.test/clip.mp4',
      active: true,
      muted: false,
      onSeeking: (value) => seeking.push(value),
    },
  };
}
test('Scrubbing pauses playback, previews the target time, commits it on release and resumes only an active clip', async () => {
  const h = harness();
  let root;
  await act(async () => {
    root = create(React.createElement(h.Component, h.props));
  });
  await act(async () => h.events.statusChange({ status: 'readyToPlay' }));
  const slider = () => root.root.findByType('Slider');
  assert.equal(slider().props.maximumValue, 90);
  await act(async () => slider().props.onSlidingStart());
  assert.equal(h.seeking.at(-1), true);
  await act(async () => slider().props.onValueChange(37));
  assert.equal(h.player.currentTime, 0);
  assert.equal(slider().props.value, 37);
  await act(async () => slider().props.onSlidingComplete(37));
  assert.equal(h.player.currentTime, 37);
  assert.equal(h.seeking.at(-1), false);
  await act(async () => slider().props.onSlidingStart());
  await act(async () =>
    root.update(
      React.createElement(h.Component, { ...h.props, active: false }),
    ),
  );
  const plays = h.player.plays;
  await act(async () => slider().props.onSlidingComplete(55));
  assert.equal(h.player.plays, plays);
  assert.equal(h.seeking.at(-1), false);
  await act(async () => root.unmount());
  assert.equal(Object.keys(h.events).length, 0);
});
test('Autoplay-off survives scrubbing and playback speeds change the native player without a new video instance', async () => {
  const h = harness(false);
  let root;
  await act(async () => {
    root = create(React.createElement(h.Component, h.props));
  });
  await act(async () => h.events.statusChange({ status: 'readyToPlay' }));
  assert.equal(h.player.plays, 0);
  await act(async () => root.root.findByType('Slider').props.onSlidingStart());
  await act(async () =>
    root.root.findByType('Slider').props.onSlidingComplete(25),
  );
  assert.equal(h.player.plays, 0);
  const speed = root.root
    .findAllByType('Button')
    .find((node) =>
      node.props.accessibilityLabel?.startsWith('Playback speed'),
    );
  await act(async () => speed.props.onPress());
  assert.equal(h.player.playbackRate, 1.25);
  await act(async () => root.unmount());
});
