const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { create, act } = require('react-test-renderer');
const { load } = require('./test-support.cjs');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function launchFixture(reducedMotion = false) {
  let nextId = 0, finished = 0, hidden = 0, stateListener;
  const timers = new Map(), signals = [];
  const animation = {
    createAnimatedComponent: value => value,
    useSharedValue(initial) { const cell = React.useRef(null); if (!cell.current) cell.current = { value: initial, get() { return this.value; }, set(value) { this.value = value; } }; return cell.current; },
    useAnimatedStyle: fn => fn(), useAnimatedProps: fn => fn(), cancelAnimation() {},
    withTiming(value) { signals.push(value); return value; }, withRepeat: value => value, withDelay: (_, value) => value, withSequence: (...values) => values.at(-1), Easing: { inOut: value => value, ease: 'ease' },
  };
  const { LaunchScreen } = load('src/components/LaunchScreen.tsx', {
    react: React, 'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': { View: 'View', Text: 'Text', StyleSheet: { create: value => value }, useWindowDimensions: () => ({ width: 390 }), AppState: { addEventListener: (_, fn) => { stateListener = fn; return { remove() {} }; } } },
    'react-native-reanimated': { __esModule: true, ...animation, default: { View: 'AnimatedView', createAnimatedComponent: value => value } },
    './BrandMark': { BrandMark: 'BrandMark' },
    'react-native-svg': { __esModule: true, ...Object.fromEntries(['default', 'Circle', 'ClipPath', 'Defs', 'Ellipse', 'G', 'Path', 'RadialGradient', 'Stop'].map(value => [value, value === 'default' ? 'Svg' : value])) },
    'expo-splash-screen': { hideAsync: async () => { hidden++; } }, '@/providers/Experience': { useExperience: () => ({ reducedMotion, ready: true }) },
  }, { setTimeout(fn, delay) { const id = ++nextId; timers.set(id, { fn, delay }); return id; }, clearTimeout: id => timers.delete(id) });
  return { LaunchScreen, signals, get finished() { return finished; }, get hidden() { return hidden; }, finish: () => { finished++; }, background: () => stateListener('background'), async fire(delay) { await act(async () => { for (const [id, timer] of [...timers]) if (timer.delay === delay) { timers.delete(id); timer.fn(); } }); } };
}
test('Favicon launch hides the native frame after painting, finishes once, and never waits for network', async () => {
  const f = launchFixture(); let root;
  await act(async () => { root = create(React.createElement(f.LaunchScreen, { ready: true, onFinish: f.finish })); });
  assert.equal(f.hidden, 0);
  await act(async () => root.root.findAllByType('AnimatedView')[0].props.onLayout());
  assert.equal(f.hidden, 1); assert.equal(f.finished, 0);
  await f.fire(170); assert.equal(f.finished, 1);
  await act(async () => f.background()); await f.fire(8500); assert.equal(f.finished, 1);
  await act(async () => root.unmount());
});
test('Reduced-motion launch skips the pulse and a stuck resource cannot trap the app', async () => {
  const still = launchFixture(true); let root;
  await act(async () => { root = create(React.createElement(still.LaunchScreen, { ready: true, onFinish: still.finish })); });
  await act(async () => root.root.findAllByType('AnimatedView')[0].props.onLayout());
  assert.equal(still.signals.length, 0); await still.fire(0); assert.equal(still.finished, 1);
  await act(async () => root.unmount());
  const stalled = launchFixture();
  await act(async () => { root = create(React.createElement(stalled.LaunchScreen, { ready: false, onFinish: stalled.finish })); });
  await act(async () => root.root.findAllByType('AnimatedView')[0].props.onLayout());
  await stalled.fire(1560); assert.equal(stalled.finished, 0); await stalled.fire(8500); assert.equal(stalled.finished, 1);
  await act(async () => root.unmount());
});
test('Selected All chips keep readable contrast in every app palette and cannot shrink away', async () => {
  const palette = load('src/lib/themePalette.ts');
  for (const choice of palette.accentChoices) {
    const { FilterChip } = load('src/components/FilterChip.tsx', {
      'react/jsx-runtime': require('react/jsx-runtime'), 'react-native': { Text: 'Text' }, '@expo/vector-icons/Ionicons': 'Icon',
      '@/lib/theme': { useColors: () => palette.paletteFor(choice.id), fonts: {} }, './Motion': { MotionPressable: 'Button' },
    });
    let root; await act(async () => { root = create(React.createElement(FilterChip, { label: 'All', selected: true, onPress() {} })); });
    const button = root.root.findByType('Button'), label = root.root.findByType('Text');
    assert.equal(label.props.children, 'All'); assert.equal(button.props.accessibilityState.selected, true);
    assert.notEqual(label.props.style.color, button.props.style.backgroundColor); assert.equal(button.props.style.flexShrink, 0); assert.ok(button.props.style.minHeight >= 44);
    await act(async () => root.unmount());
  }
});
test('Collection reorder applies to fresh data and cannot overwrite a concurrent addition', async () => {
  let uid = 'alpha', current = { uid, workIds: ['one', 'two', 'added-on-web'] }, updated;
  const fs = { doc: (...args) => args, runTransaction: async (_, fn) => fn({ get: async () => ({ exists: () => true, data: () => current }), update: (_, data) => { updated = data; }, delete() {} }) };
  const library = load('src/lib/collections.ts', { 'firebase/firestore': fs, './firebase': { firebase: () => ({ auth: { currentUser: { uid } }, db: {} }) } });
  await library.moveCollectionWork('alpha', 'shelf', 'two', -1);
  assert.deepEqual(Array.from(updated.workIds), ['two', 'one', 'added-on-web']);
  current = { ...current, uid: 'someone-else' }; updated = undefined;
  await assert.rejects(library.moveCollectionWork('alpha', 'shelf', 'two', -1), /owner/); assert.equal(updated, undefined);
  uid = 'beta'; await assert.rejects(library.moveCollectionWork('alpha', 'shelf', 'two', -1), /account changed/);
  assert.throws(() => library.collectionDetails(' ', '', false), /name/);
});
test('Reading statistics exclude invalid/future time and do not invent missing measurements', () => {
  const { historySummary } = load('src/lib/readingHistory.ts', { 'firebase/firestore': {}, './firebase': {} });
  const now = Date.parse('2026-10-20T12:00:00Z');
  const entries = [{ mangaId: 'one', readAt: '2026-10-20T11:00:00Z', readingTimeMinutes: 2 }, { mangaId: 'one', readAt: '2026-10-19T11:00:00Z' }, { mangaId: 'two', readAt: '2026-09-01T11:00:00Z', readingTimeMinutes: 5 }, { mangaId: 'two', readAt: '2027-01-01T11:00:00Z', readingTimeMinutes: 50 }, { mangaId: 'one', readAt: 'invalid', readingTimeMinutes: 100 }];
  assert.deepEqual(JSON.parse(JSON.stringify(historySummary(entries, 'week', now))), { visits: 2, titles: 1, minutes: 2, measured: 1, longest: 2 });
  assert.equal(historySummary(entries, 'all', now).minutes, 7);
  assert.equal(historySummary([{ mangaId: 'one', readAt: '2026-10-19T11:00:00Z' }], 'week', now).longest, null);
});
test('Store distributions reject card and coin checkout before opening a browser or calling payments', async () => {
  for (const distribution of ['store', undefined]) {
    const policy = load('src/lib/distribution.ts', { 'expo-constants': { expoConfig: { extra: { distribution } } } });
    let calls = 0;
    const library = load('src/lib/membership.ts', { '@react-native-async-storage/async-storage': {}, 'expo-web-browser': { openBrowserAsync: async () => { calls++; } }, './firebase': { firebase: () => ({}) }, './api': { api: () => { calls++; } }, './distribution': policy });
    await assert.rejects(library.purchaseByCard('alpha', { item: 'platinum', tier: 'monthly' }), /store version/);
    await assert.rejects(library.purchaseByCoins('alpha', { item: 'verification' }), /store version/); assert.equal(calls, 0);
  }
});
test('Reading sessions count foreground time, preserve another session, and never write protected reward fields', async () => {
  let clock = 1000, onState, onTimer, activity = {}, cleared = 0;
  const writes = [], auth = { currentUser: { uid: 'alpha' } };
  class Clock extends Date { constructor(value = clock) { super(value); } static now() { return clock; } }
  const sdk = {
    collection: (_, ...parts) => ({ path: parts.join('/') }),
    doc: (parent, ...parts) => parts.length ? { path: parts.join('/') } : { path: parent.path + '/session', id: 'session' },
    setDoc: async (ref, value) => { writes.push({ ref, value }); if (ref.path.endsWith('/current')) activity = value; },
    updateDoc: async (ref, value) => writes.push({ ref, value }),
    runTransaction: async (_, fn) => fn({ get: async () => ({ exists: () => true, data: () => activity }), update: (_, value) => { activity = { ...activity, ...value }; cleared++; } }),
  };
  const { useReadingSession } = load('src/hooks/useReadingSession.ts', {
    react: React, 'react-native': { AppState: { currentState: 'active', addEventListener: (_, fn) => { onState = fn; return { remove() {} }; } } },
    'expo-router': { useIsFocused: () => true }, 'firebase/firestore': sdk, '@/lib/firebase': { firebase: () => ({ auth, db: {} }) },
  }, { Date: Clock, setInterval: fn => { onTimer = fn; return 1; }, clearInterval() {} });
  function Probe() { useReadingSession('alpha', 'world', 'A world', '', 'chapter', 'A chapter'); return null; }
  const drain = async () => { for (let i = 0; i < 15; i++) await Promise.resolve(); };
  let root; await act(async () => { root = create(React.createElement(Probe)); await drain(); });
  clock += 60000; await act(async () => { onTimer(); await drain(); });
  clock += 0; await act(async () => { onState('background'); await drain(); });
  clock += 300000; await act(async () => { onState('active'); await drain(); });
  clock += 15000; await act(async () => { onTimer(); await drain(); });
  assert.equal(writes.filter(write => write.ref.path.includes('/history/')).at(-1).value.readingTimeMinutes, 1.25);
  assert.ok(writes.every(write => !['streakDays', 'coins', 'isPlatinum'].some(key => Object.hasOwn(write.value, key))));
  activity = { ...activity, nativeSessionId: 'another-device' }; const before = cleared;
  await act(async () => { root.unmount(); await drain(); }); assert.equal(cleared, before);
});
test('Direct and store Android validation rejects missing or mismatched Firebase files before an EAS build', () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawnSync } = require('node:child_process');
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'ileotaku-store-qa-')), file = path.join(folder, 'google-services.json'), settings = require('../config/firebase.public.json');
  const env = { ...process.env, EAS_BUILD_PLATFORM: 'android', EAS_BUILD_PROFILE: 'production', GOOGLE_SERVICES_JSON: file };
  const run = () => spawnSync(process.execPath, ['scripts/validate-release.mjs'], { env, encoding: 'utf8' });
  try {
    for (const profile of ['production', 'release', 'preview']) { env.EAS_BUILD_PROFILE = profile; assert.equal(run().status, 1); }
    const config = { project_info: { project_id: settings.projectId, project_number: settings.messagingSenderId }, client: [{ client_info: { android_client_info: { package_name: 'wrong.package' } } }] };
    fs.writeFileSync(file, JSON.stringify(config)); assert.equal(run().status, 1);
    config.client[0].client_info.android_client_info.package_name = 'com.ileotaku.mobile';
    fs.writeFileSync(file, JSON.stringify(config));
    for (const profile of ['production', 'release', 'preview']) { env.EAS_BUILD_PROFILE = profile; const good = run(); assert.equal(good.status, 0, good.stderr); }
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
});
