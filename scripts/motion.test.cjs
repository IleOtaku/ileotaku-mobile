const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { act, create } = require('react-test-renderer');
const { load } = require('./test-support.cjs');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
test('Ambient motion runs only while visible and foregrounded, cancels immediately for reduced motion and removes app listeners', async () => {
  let reducedMotion = false,
    listener,
    repeats = 0,
    cancels = 0;
  const native = {
    View: 'View',
    StyleSheet: { create: (value) => value, absoluteFill: {} },
    AppState: {
      currentState: 'active',
      addEventListener: (_name, callback) => {
        listener = callback;
        return {
          remove: () => {
            listener = null;
          },
        };
      },
    },
  };
  const mocks = {
    react: React,
    'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': native,
  };
  mocks['@/hooks/useAppActive'] = load('src/hooks/useAppActive.ts', mocks);
  mocks['@/providers/Experience'] = {
    useExperience: () => ({ reducedMotion }),
  };
  mocks['react-native-reanimated'] = {
    __esModule: true,
    default: { View: 'AnimatedView' },
    Easing: { linear: (value) => value },
    ReduceMotion: { System: 'system' },
    useSharedValue: (value) => {
      const ref = React.useRef({ get: () => value, set: () => {} });
      return ref.current;
    },
    useAnimatedStyle: () => ({}),
    withTiming: () => 360,
    withRepeat: () => {
      repeats++;
      return 360;
    },
    cancelAnimation: () => {
      cancels++;
    },
  };
  const { AmbientOrbits } = load('src/components/AmbientOrbits.tsx', mocks);
  let root;
  await act(async () => {
    root = create(React.createElement(AmbientOrbits, { active: false }));
  });
  assert.equal(repeats, 0);
  await act(async () =>
    root.update(React.createElement(AmbientOrbits, { active: true })),
  );
  assert.equal(repeats, 1);
  let cancelled = cancels;
  await act(async () => listener('background'));
  assert.ok(cancels > cancelled);
  assert.equal(repeats, 1);
  await act(async () => listener('active'));
  assert.equal(repeats, 2);
  reducedMotion = true;
  cancelled = cancels;
  await act(async () =>
    root.update(React.createElement(AmbientOrbits, { active: true })),
  );
  assert.ok(cancels > cancelled);
  assert.equal(repeats, 2);
  await act(async () => root.unmount());
  assert.equal(listener, null);
});
