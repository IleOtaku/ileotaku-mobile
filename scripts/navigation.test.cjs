const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { act, create } = require('react-test-renderer');
const { load } = require('./test-support.cjs');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function harness(reducedMotion = false) {
  const feedModes = { clear: false, autoScroll: false }, listeners = {}, visibility = [], navigated = [], pushed = [], emitted = [];
  let prevented = false;
  const on = (name, callback) => { listeners[name] = callback; return { remove: () => delete listeners[name] }; };
  const native = { View: 'View', Text: 'Text', ScrollView: 'ScrollView', Modal: ({ visible, ...props }) => visible ? React.createElement('Modal', props, props.children) : null, StyleSheet: { create: value => value, absoluteFill: {} }, AppState: { addEventListener: on }, Keyboard: { addListener: on, dismiss: () => {} }, useWindowDimensions: () => ({ height: 844, width: 390 }) };
  const mocks = {
    react: React, 'react/jsx-runtime': require('react/jsx-runtime'), 'react-native': native,
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 24, right: 0, bottom: 24, left: 0 }), SafeAreaView: 'SafeAreaView' },
    'expo-router': { router: { push: value => pushed.push(value) } },
    'expo-linear-gradient': { LinearGradient: 'Gradient' }, '@expo/vector-icons/Ionicons': { __esModule: true, default: 'Icon' },
    '@/providers/Experience': { useExperience: () => ({ reducedMotion }) }, '@/lib/worlds': { setWorldsOpen: value => visibility.push(value) }, '@/lib/feedModes': { useFeedModes: () => feedModes },
    '@/lib/theme': load('src/lib/theme.ts'), './BrandMark': { BrandMark: 'BrandMark' }, './AmbientOrbits': { AmbientOrbits: 'AmbientOrbits' }, './Motion': { MotionPressable: 'Button', Reveal: 'Reveal' }, './ui': { Label: 'Label', type: { small: {} } },
  };
  mocks['@/providers/Social'] = { useSocial: () => ({ unread: 4, alerts: 2 }) };
  mocks['./animation/AnimationShortcut'] = load('src/components/animation/AnimationShortcut.tsx', { ...mocks, '../Motion': mocks['./Motion'], '../ui': mocks['./ui'] });
  mocks['./SocialShortcuts'] = load('src/components/SocialShortcuts.tsx', mocks);
  const { WorldsNavigation } = load('src/components/WorldsNavigation.tsx', mocks);
  const state = { index: 0, routes: ['index', 'feed', 'library', 'profile'].map(name => ({ key: `key-${name}`, name })) };
  const props = { state, descriptors: { 'key-index': { navigation: { addListener: (name, callback) => { const listener = on(name, callback); return () => listener.remove(); } } } }, emitter: { emit: event => { emitted.push(event); return { defaultPrevented: prevented }; } }, navigateToTab: key => navigated.push(key) };
  return { Component: WorldsNavigation, props, listeners, visibility, navigated, pushed, emitted, prevent: value => { prevented = value; } };
}
const button = (root, label) => root.root.findAllByType('Button').find(node => node.props.accessibilityLabel === label);

test('Worlds navigation switches by the SDK route key, preserves cancellation and closes without changing active-screen history', async () => {
  const h = harness(); let root;
  await act(async () => { root = create(React.createElement(h.Component, h.props)); });
  await act(async () => button(root, 'Open IleOtaku worlds').props.onPress());
  assert.equal(h.visibility.at(-1), true);
  h.prevent(true); await act(async () => button(root, 'Go to Watch').props.onPress());
  assert.equal(h.navigated.length, 0); assert.equal(h.visibility.at(-1), true);
  h.prevent(false); await act(async () => button(root, 'Go to Watch').props.onPress());
  assert.deepEqual(h.navigated, ['key-feed']); assert.equal(h.emitted.at(-1).target, 'key-feed'); assert.equal(h.visibility.at(-1), false);
  await act(async () => button(root, 'Open IleOtaku worlds').props.onPress());
  await act(async () => button(root, 'Go to Discover').props.onPress());
  assert.equal(h.navigated.length, 1); assert.equal(h.visibility.at(-1), false);
  await act(async () => root.unmount()); assert.equal(Object.keys(h.listeners).length, 0);
});
test('Worlds closes for native back, background and route blur, and keeps the launcher clear of the keyboard', async () => {
  const h = harness(true); let root;
  await act(async () => { root = create(React.createElement(h.Component, h.props)); });
  await act(async () => button(root, 'Open IleOtaku worlds').props.onPress());
  assert.equal(root.root.findByType('Modal').props.animationType, 'none');
  await act(async () => root.root.findByType('Modal').props.onRequestClose()); assert.equal(h.visibility.at(-1), false);
  await act(async () => h.listeners.keyboardDidShow()); assert.equal(button(root, 'Open IleOtaku worlds'), undefined);
  await act(async () => h.listeners.keyboardDidHide());
  await act(async () => button(root, 'Open IleOtaku worlds').props.onPress());
  await act(async () => h.listeners.change('background')); assert.equal(h.visibility.at(-1), false);
  await act(async () => button(root, 'Open IleOtaku worlds').props.onPress());
  await act(async () => h.listeners.blur()); assert.equal(h.visibility.at(-1), false);
  await act(async () => root.unmount()); assert.equal(h.visibility.at(-1), false);
});
test('Studio and preferences remain reachable from the custom switcher without creating duplicate tab routes', async () => {
  const h = harness(); let root;
  await act(async () => { root = create(React.createElement(h.Component, h.props)); });
  await act(async () => button(root, 'Open IleOtaku worlds').props.onPress());
  await act(async () => button(root, 'Open the video editor').props.onPress());
  assert.equal(h.visibility.at(-1), false); assert.deepEqual(h.pushed, ['/video-editor']);
  await act(async () => button(root, 'Open IleOtaku worlds').props.onPress());
  await act(async () => button(root, 'App preferences').props.onPress());
  assert.deepEqual(h.pushed, ['/video-editor', '/settings']); assert.equal(h.navigated.length, 0);
  await act(async () => root.unmount());
});
test('Messages and activity open native stack routes and close Worlds before feed playback can resume', async () => {
  const h = harness(); let root;
  await act(async () => { root = create(React.createElement(h.Component, h.props)); });
  await act(async () => button(root, 'Open IleOtaku worlds').props.onPress());
  await act(async () => button(root, 'Your people. 4 unread moments').props.onPress());
  assert.equal(h.pushed.at(-1), '/messages'); assert.equal(h.visibility.at(-1), false);
  await act(async () => button(root, 'Open IleOtaku worlds').props.onPress());
  await act(async () => button(root, 'Your world. 2 new updates').props.onPress());
  assert.equal(h.pushed.at(-1), '/notifications'); assert.equal(h.visibility.at(-1), false);
  await act(async () => root.unmount());
});

