const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { create, act } = require('react-test-renderer');
const { load } = require('./test-support.cjs');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
test('App accents persist per account and disappear when membership ends or accounts change', async () => {
  const palette = load('src/lib/themePalette.ts');
  const theme = load('src/lib/theme.ts', { react: React });
  const storage = new Map(); let user = { uid: 'alpha' }, profile = { isPlatinum: true }, controls, color;
  const { ThemeProvider, useAppTheme } = load('src/providers/Theme.tsx', {
    react: React, 'react/jsx-runtime': require('react/jsx-runtime'),
    '@react-native-async-storage/async-storage': { getItem: async key => storage.get(key), setItem: async (key, value) => storage.set(key, value) },
    '@/lib/theme': theme, '@/lib/themePalette': palette,
    '@/lib/accountPreferences': { hasPlatinum: value => value?.isPlatinum === true },
    '@/hooks/useClock': { useClock: () => Date.now() }, './Session': { useSession: () => ({ user, profile }) },
  });
  function Probe() { controls = useAppTheme(); color = theme.useColors().gold; return null; }
  const tree = () => React.createElement(ThemeProvider, null, React.createElement(Probe));
  let root; await act(async () => { root = create(tree()); });
  await act(async () => { await controls.choose('purple'); });
  assert.equal(color, '#b49aff'); assert.equal(storage.get('ileotaku:app-accent:v1:alpha'), 'purple');
  user = { uid: 'beta' }; profile = { isPlatinum: false };
  await act(async () => root.update(tree()));
  assert.equal(color, '#d4a843'); await assert.rejects(controls.choose('purple'), /Platinum/);
  user = { uid: 'alpha' }; profile = { isPlatinum: true }; await act(async () => root.update(tree()));
  assert.equal(color, '#b49aff');
  profile = { isPlatinum: false }; await act(async () => root.update(tree())); assert.equal(color, '#d4a843');
  await act(async () => root.unmount());
});
test('Media export checks fresh message restrictions and account identity after download', async () => {
  let uid = 'alpha', fresh, saved = 0, shared = 0, removed = 0, afterDownload = () => {};
  const Platform = { OS: 'android', Version: 36 };
  const source = { id: 'message', conversationId: 'chat', senderId: 'beta', text: '', createdAt: new Date().toISOString(), mediaType: 'image', mediaUrl: 'https://example.com/photo.jpg' };
  fresh = { ...source };
  const auth = { currentUser: { uid } };
  class File { constructor() { this.uri = 'file:///cache/export.jpg'; this.exists = false; } static async downloadFileAsync(url, target) { target.exists = true; afterDownload(); return target; } delete() { removed++; this.exists = false; } }
  const api = load('src/lib/messageExport.ts', {
    'firebase/firestore': { doc: () => ({}), getDoc: async () => ({ exists: () => !!fresh, data: () => fresh, id: 'message' }) },
    'expo-file-system': { File, Paths: { cache: 'file:///cache' } }, 'expo-media-library': { Asset: { create: async () => { saved++; } }, requestPermissionsAsync: async () => ({ granted: true }) },
    'expo-sharing': { isAvailableAsync: async () => true, shareAsync: async () => { shared++; } },
    'react-native': { Platform },
    './firebase': { firebase: () => ({ db: {}, auth }) },
    './messagePresentation': { messageVisible: value => !value.isDeleted }, './voiceMedia': { voicePlaybackUrl: value => value },
  });
  await api.exportSharedMessage(source, uid, source.mediaUrl, true); assert.equal(saved, 1);
  Platform.Version = 29;
  assert.equal(await api.exportSharedMessage(source, uid, source.mediaUrl, true), 'share');
  assert.equal(shared, 1); assert.equal(saved, 1);
  Platform.Version = 36;
  afterDownload = () => { fresh = { ...source, viewSettings: { mode: 'view_once' } }; };
  await assert.rejects(api.exportSharedMessage(source, uid, source.mediaUrl, true), /no longer available/); assert.equal(saved, 1);
  fresh = { ...source }; afterDownload = () => { auth.currentUser = { uid: 'other' }; };
  await assert.rejects(api.exportSharedMessage(source, 'alpha', source.mediaUrl, true), /account changed/); assert.equal(saved, 1); assert.equal(removed, 4);
  assert.equal(api.exportableMessage({ ...source, privateMedia: [{}] }, 'alpha'), false);
});
test('View-control choices reject invalid limits before upload', () => {
  const { newViewChoice, viewChoiceLabel } = load('src/lib/viewControls.ts');
  assert.throws(() => newViewChoice('multi_view', 11), /ten/);
  assert.throws(() => newViewChoice('multi_view', 1.5), /ten/);
  assert.throws(() => newViewChoice('timed', 0), /minute/);
  assert.throws(() => newViewChoice('timed', Infinity), /minute/);
  assert.equal(newViewChoice('timed', 1440).deleteAfterMinutes, 1440);
  assert.equal(viewChoiceLabel(newViewChoice('multi_view', 3)), '3 views total');
});
test('A newly loaded voice preview plays without seeking against an unknown duration and failed sources can retry', async () => {
  let plays = 0, seeks = 0, replacements = 0;
  const status = { isLoaded: true, playing: false, duration: 0, currentTime: 0, didJustFinish: false, error: null };
  const player = { play() { plays++; }, pause() {}, seekTo: async () => { seeks++; }, setPlaybackRate() {}, replace() { replacements++; } };
  const subscription = () => ({ remove() {} });
  const { VoicePlayer } = load('src/components/messages/VoicePlayer.tsx', {
    react: React, 'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': { View: 'View', Text: 'Text', ActivityIndicator: 'Spinner', Alert: { alert() {} }, AppState: { addEventListener: subscription }, DeviceEventEmitter: { emit() {}, addListener: subscription } },
    'expo-audio': { useAudioPlayer: () => player, useAudioPlayerStatus: () => status, setAudioModeAsync: async () => {} },
    'expo-router': { useFocusEffect() {} }, '@react-native-community/slider': 'Slider', '@expo/vector-icons/Ionicons': 'Icon',
    '@/lib/audioActivity': { audioActivity: () => undefined }, '@/lib/voiceMedia': { voicePlaybackUrl: value => value }, '@/lib/messagePresentation': { clock: String },
    '@/lib/theme': { useColors: () => ({ gold: '#d4a843', goldLight: '#f0c96a' }), fonts: {} }, '../Motion': { MotionPressable: 'Pressable' },
  });
  let root; const render = () => React.createElement(VoicePlayer, { uri: 'file:///voice.m4a' });
  await act(async () => { root = create(render()); });
  const play = () => root.root.findAllByType('Pressable')[0].props.onPress();
  await act(play); assert.equal(plays, 1); assert.equal(seeks, 0);
  status.didJustFinish = true; status.duration = 4; await act(async () => root.update(render())); await act(play); assert.equal(seeks, 1);
  status.error = 'Unavailable'; status.isLoaded = false; await act(async () => root.update(render())); await act(play); assert.equal(replacements, 1);
  await act(async () => root.unmount());
});
test('A stalled voice preview offers retry instead of remaining disabled forever, and a retry can play', async () => {
  let replacements = 0, plays = 0, sequence = 0;
  const timers = new Map(), status = { isLoaded: false, playing: false, duration: 0, currentTime: 0, error: null };
  const player = { pause() {}, play() { plays++; }, replace() { replacements++; }, seekTo: async () => {}, setPlaybackRate() {} };
  const subscription = () => ({ remove() {} });
  const { VoicePlayer } = load('src/components/messages/VoicePlayer.tsx', {
    react: React, 'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': { View: 'View', Text: 'Text', ActivityIndicator: 'Spinner', Alert: { alert() {} }, AppState: { addEventListener: subscription }, DeviceEventEmitter: { emit() {}, addListener: subscription } },
    'expo-audio': { useAudioPlayer: () => player, useAudioPlayerStatus: () => status, setAudioModeAsync: async () => {} },
    'expo-router': { useFocusEffect() {} }, '@react-native-community/slider': 'Slider', '@expo/vector-icons/Ionicons': 'Icon',
    '@/lib/audioActivity': { audioActivity: () => undefined }, '@/lib/voiceMedia': { voicePlaybackUrl: value => value }, '@/lib/messagePresentation': { clock: String },
    '@/lib/theme': { useColors: () => ({ gold: '#d4a843' }), fonts: {} }, '../Motion': { MotionPressable: 'Pressable' },
  }, { setTimeout: fn => { timers.set(++sequence, fn); return sequence; }, clearTimeout: id => timers.delete(id) });
  let root; const render = () => React.createElement(VoicePlayer, { uri: 'file:///voice.m4a' });
  await act(async () => { root = create(render()); });
  const button = () => root.root.findAllByType('Pressable')[0];
  assert.equal(button().props.disabled, true); assert.equal(root.root.findAllByType('Spinner').length, 1);
  await act(async () => { for (const fn of [...timers.values()]) fn(); });
  assert.equal(button().props.disabled, false); assert.equal(button().props.accessibilityLabel, 'Retry voice note');
  await act(async () => button().props.onPress()); assert.equal(replacements, 1);
  status.isLoaded = true; status.duration = 3;
  await act(async () => root.update(render()));
  await act(async () => button().props.onPress()); assert.equal(plays, 1);
  assert.equal(root.root.findAllByProps({ accessibilityRole: 'alert' }).length, 0);
  await act(async () => root.unmount()); assert.equal(timers.size, 0);
});
