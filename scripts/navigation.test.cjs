const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { act, create } = require('react-test-renderer');
const { load } = require('./test-support.cjs');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function harness({ current = 'index', clear = false, user = { uid: 'u1' }, profile = { displayName: 'Ada', isCreator: false } } = {}) {
  const listeners = {}, visibility = [], navigated = [], pushed = [], emitted = [], calls = [];
  let prevented = false;
  const on = (name, callback) => { listeners[name] = callback; return { remove: () => delete listeners[name] }; };
  const native = { View: 'View', Text: 'Text', Pressable: 'Press', ActivityIndicator: 'Spinner', Platform: { OS: 'android' }, Alert: { alert: () => {} }, Modal: ({ visible, ...props }) => visible ? React.createElement('Modal', props, props.children) : null, StyleSheet: { create: value => value, absoluteFill: {}, hairlineWidth: 1 }, Keyboard: { addListener: on } };
  const mocks = {
    react: React, 'react/jsx-runtime': require('react/jsx-runtime'), 'react-native': native,
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 24, right: 0, bottom: 24, left: 0 }) },
    'expo-router': { router: { push: value => pushed.push(value) } },
    'expo-linear-gradient': { LinearGradient: 'Gradient' }, '@expo/vector-icons/Ionicons': { __esModule: true, default: 'Icon' },
    '@/lib/worlds': { setWorldsOpen: value => visibility.push(value) }, '@/lib/feedModes': { useFeedModes: () => ({ clear, autoScroll: false }) },
    '@/lib/theme': load('src/lib/theme.ts'), './Motion': { MotionPressable: 'Button' }, './Avatar': { Avatar: 'Avatar' },
    '@/providers/Session': { useSession: () => ({ user, profile }) }, '@/providers/Social': { useSocial: () => ({ unread: 4, alerts: 2 }) },
    '@/lib/api': { api: async (path) => { calls.push(path); return {}; } }, '@/lib/policy': { readableError: e => String(e) },
    '@/lib/creatorStudio': { creatorCanPublish: p => !!p?.isCreator },
  };
  mocks['./CreateSheet'] = load('src/components/CreateSheet.tsx', mocks);
  const { TabBar } = load('src/components/TabBar.tsx', mocks);
  const routes = ['index', 'feed', 'animations', 'library', 'profile'].map(name => ({ key: `key-${name}`, name }));
  const state = { index: routes.findIndex(route => route.name === current), routes };
  const props = { state, descriptors: {}, emitter: { emit: event => { emitted.push(event); return { defaultPrevented: prevented }; } }, navigateToTab: key => navigated.push(key) };
  return { Component: TabBar, props, listeners, visibility, navigated, pushed, emitted, calls, prevent: value => { prevented = value; } };
}
const button = (root, label) => root.root.findAllByType('Button').find(node => node.props.accessibilityLabel === label);

test('The tab bar switches in one tap by the SDK route key and honours a cancelled tab press', async () => {
  const h = harness(); let root;
  await act(async () => { root = create(React.createElement(h.Component, h.props)); });
  h.prevent(true); await act(async () => button(root, 'Watch').props.onPress());
  assert.equal(h.navigated.length, 0); assert.equal(h.emitted.at(-1).target, 'key-feed');
  h.prevent(false); await act(async () => button(root, 'Watch').props.onPress());
  assert.deepEqual(h.navigated, ['key-feed']);
  await act(async () => button(root, 'Home, 6 new').props.onPress());
  assert.deepEqual(h.navigated, ['key-feed'], 'pressing the tab you are on does not push history');
  await act(async () => root.unmount()); assert.equal(Object.keys(h.listeners).length, 0);
});
test('Anime has its own tab between Watch and Create, one tap from anywhere', async () => {
  const h = harness(); let root;
  await act(async () => { root = create(React.createElement(h.Component, h.props)); });
  const order = root.root.findAllByType('Button').map(node => node.props.accessibilityLabel).filter(label => ['Home, 6 new', 'Watch', 'Anime', 'Create', 'Library', 'You'].includes(label));
  assert.deepEqual(order, ['Home, 6 new', 'Watch', 'Anime', 'Create', 'Library', 'You']);
  await act(async () => button(root, 'Anime').props.onPress());
  assert.deepEqual(h.navigated, ['key-animations']);
  await act(async () => root.unmount());
});
test('Home carries the unread messages and activity badge, and the bar steps aside for the keyboard and Clear display', async () => {
  const h = harness(); let root;
  await act(async () => { root = create(React.createElement(h.Component, h.props)); });
  assert.ok(button(root, 'Home, 6 new'));
  await act(async () => h.listeners.keyboardDidShow()); assert.equal(button(root, 'Watch'), undefined);
  await act(async () => h.listeners.keyboardDidHide()); assert.ok(button(root, 'Watch'));
  await act(async () => root.unmount());
  const cleared = harness({ current: 'feed', clear: true }); let other;
  await act(async () => { other = create(React.createElement(cleared.Component, cleared.props)); });
  assert.equal(button(other, 'Watch'), undefined);
  await act(async () => other.unmount());
});
test('Create pauses the feed while open and routes to each studio, sending guests to sign in', async () => {
  const h = harness(); let root;
  await act(async () => { root = create(React.createElement(h.Component, h.props)); });
  await act(async () => button(root, 'Create').props.onPress());
  assert.equal(h.visibility.at(-1), true);
  await act(async () => button(root, 'Video. Clips, music, text').props.onPress());
  assert.deepEqual(h.pushed, ['/video-editor']); assert.equal(h.visibility.at(-1), false);
  await act(async () => button(root, 'Create').props.onPress());
  await act(async () => button(root, 'Series. Turn on creator tools').props.onPress());
  assert.deepEqual(h.calls, ['/api/creator/account']); assert.equal(h.pushed.at(-1), '/creator-studio');
  await act(async () => root.unmount()); assert.equal(h.visibility.at(-1), false);
  const guest = harness({ user: null, profile: null }); let other;
  await act(async () => { other = create(React.createElement(guest.Component, guest.props)); });
  await act(async () => button(other, 'Create').props.onPress());
  await act(async () => button(other, 'Moment. Words, photos or a poll').props.onPress());
  assert.deepEqual(guest.pushed, ['/auth']);
  await act(async () => other.unmount());
});
test('Creators get the series and animation studios directly', async () => {
  const h = harness({ profile: { displayName: 'Ada', isCreator: true } }); let root;
  await act(async () => { root = create(React.createElement(h.Component, h.props)); });
  await act(async () => button(root, 'Create').props.onPress());
  assert.ok(button(root, 'Animation. Films and episodes'));
  await act(async () => button(root, 'Series. Write or draw chapters').props.onPress());
  assert.deepEqual(h.pushed, ['/creator-studio']); assert.equal(h.calls.length, 0);
  await act(async () => root.unmount());
});
