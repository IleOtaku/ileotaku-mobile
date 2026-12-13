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

test('Discover stops its orbits while Worlds or onboarding covers it and detaches overlay listeners on exit', async () => {
  let focused = true;
  const listeners = {};
  const { default: Discover } = load('src/app/(tabs)/index.tsx', {
    '@/components/FilterBar': { FilterBar: 'Filters' },
    '@/components/FilterChip': { FilterChip: 'Filter' },
    react: React,
    'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': {
      DeviceEventEmitter: {
        addListener: (name, callback) => {
          listeners[name] = callback;
          return { remove: () => delete listeners[name] };
        },
      },
      FlatList: 'List',
      ScrollView: 'Scroll',
      Text: 'Text',
      TextInput: 'Input',
      View: 'View',
      useWindowDimensions: () => ({ width: 390 }),
    },
    'react-native-safe-area-context': { SafeAreaView: 'SafeArea' },
    'expo-router': { useIsFocused: () => focused, router: { push: () => {} } },
    '@/components/stories/StoriesBar': { StoriesBar: 'Stories' },
    '@/components/SocialShortcuts': { SocialShortcuts: 'Social' },
    '@/components/AmbientOrbits': { AmbientOrbits: 'Orbits' },
    '@/components/animation/AnimationShortcut': {
      AnimationShortcut: 'Animations',
    },
    '@/lib/worlds': { getWorldsOpen: () => true, WORLDS_VISIBILITY: 'worlds' },
    '@/components/Onboarding': { getTourOpen: () => false },
    '@expo/vector-icons/Ionicons': { __esModule: true, default: 'Icon' },
    '@/providers/Session': {
      useSession: () => ({ user: null, profile: null }),
    },
    '@/lib/data': { fullCatalog: async () => [] },
    '@/lib/catalogSearch': { searchCatalog: () => [] },
    '@/components/BrandMark': { BrandMark: 'Brand' },
    '@/hooks/useLoad': {
      useLoad: () => ({
        data: [],
        loading: false,
        error: '',
        reload: async () => {},
      }),
    },
    '@/lib/theme': load('src/lib/theme.ts'),
    '@/components/ui': {
      Busy: 'Busy',
      Button: 'Button',
      IconButton: 'Button',
      Label: 'Label',
      Notice: 'Notice',
      WorkCard: 'Card',
      type: {},
    },
    '@/components/Motion': { MotionPressable: 'Button', Reveal: 'Reveal' },
    '@/components/discovery/Spotlight': { Spotlight: 'Spotlight' },
    '@/components/discovery/ContinueReading': { ContinueReading: 'Continue' },
    '@/components/season/Season': { SeasonGreeting: 'Season', Snowfall: 'Snow' },
  });
  let root;
  await act(async () => {
    root = create(React.createElement(Discover));
  });
  const active = () => root.root.findByType('Orbits').props.active;
  assert.equal(active(), false);
  await act(async () => listeners.worlds(false));
  assert.equal(active(), true);
  await act(async () => listeners['ileotaku:mobile-tour-visibility'](true));
  assert.equal(active(), false);
  await act(async () => listeners['ileotaku:mobile-tour-visibility'](false));
  assert.equal(active(), true);
  focused = false;
  await act(async () => root.update(React.createElement(Discover)));
  assert.equal(active(), false);
  await act(async () => root.unmount());
  assert.equal(Object.keys(listeners).length, 0);
});
