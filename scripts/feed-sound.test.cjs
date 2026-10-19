const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { create, act } = require('react-test-renderer');
const { load } = require('./test-support.cjs');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
test('Volume-up unmutes only the foreground feed music stream and yields to recording/calls', async () => {
  let listener, removed = 0, value, activity, state = 'active';
  const { useFeedSound } = load('src/hooks/useFeedSound.ts', {
    react: React,
    'react-native': { Platform: { OS: 'android' }, AppState: { get currentState() { return state; } } },
    'expo-router': { useFocusEffect: callback => React.useEffect(callback, [callback]) },
    'react-native-volume-manager': { VolumeManager: { getVolume: async () => ({ volume: 0.5 }), addVolumeListener: callback => { listener = callback; return { remove: () => { removed++; } }; } } },
    '@/providers/Experience': { useExperience: () => ({ ready: true, preferences: { feedSound: true, volumeUnmutes: true } }) },
    '@/lib/audioActivity': { audioActivity: () => activity },
  });
  function Probe() { value = useFeedSound(); return null; }
  let root; await act(async () => { root = create(React.createElement(Probe)); });
  assert.equal(value.muted, false);
  await act(async () => value.toggle()); assert.equal(value.muted, true);
  await act(async () => listener({ type: 'ring', volume: 0.9 })); assert.equal(value.muted, true);
  await act(async () => listener({ type: 'music', volume: 0.4 })); assert.equal(value.muted, true);
  await act(async () => listener({ type: 'music', volume: 0.7 })); assert.equal(value.muted, false);
  await act(async () => value.toggle()); activity = 'recording';
  await act(async () => listener({ type: 'music', volume: 0.8 })); assert.equal(value.muted, true);
  activity = undefined; state = 'background';
  await act(async () => listener({ type: 'music', volume: 0.9 })); assert.equal(value.muted, true);
  await act(async () => root.unmount()); assert.ok(removed > 0);
});
