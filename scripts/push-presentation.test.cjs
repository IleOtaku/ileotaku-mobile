const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { create, act } = require('react-test-renderer');
const { load } = require('./test-support.cjs');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const quick = [];
const actions = { SOUND_VERSION: 3, ensureNotificationChannels: async () => {}, registerNotificationActions: async () => {},
  isQuickAction: r => r.actionIdentifier === 'reply' || r.actionIdentifier === 'read', handleNotificationAction: async r => { quick.push(r); return true; } };
test('Local sound tests and reminders play in the foreground without duplicate remote sounds or cross-account alerts', async () => {
  let handler;
  const user = { uid: 'alpha' };
  const subscription = () => ({ remove() {} });
  const { PushProvider } = load('src/providers/Push.tsx', {
    react: React, 'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': { Platform: { OS: 'android' }, AppState: { addEventListener: subscription } },
    'expo-notifications': { AndroidImportance: {}, AndroidNotificationVisibility: {}, setNotificationHandler: value => { handler = value.handleNotification; }, addNotificationResponseReceivedListener: subscription, addPushTokenListener: subscription, getLastNotificationResponseAsync: async () => null },
    'expo-device': { isDevice: true }, 'expo-constants': {},
    '@react-native-async-storage/async-storage': { getItem: async () => 'false' },
    'expo-crypto': { randomUUID: () => 'installation' },
    'expo-router': { router: { push() {} }, usePathname: () => '/notifications' },
    '@/lib/firebase': { firebase: () => ({ auth: { currentUser: user } }) },
    '@/lib/api': { api: async () => ({}) }, '@/lib/config': { API_ORIGIN: 'https://www.ileotaku.com' },
    '@/lib/appLinks': { appDestination: value => value }, '@/lib/pushErrors': { pushError: String },
    './Session': { useSession: () => ({ user }) }, './Social': { useSocial: () => ({ unread: 0, alerts: 0 }) },
    '@/lib/notificationActions': actions,
  });
  let root; await act(async () => { root = create(React.createElement(PushProvider)); });
  const notification = data => ({ request: { content: { data: { targetUid: 'alpha', url: '/notifications', ...data } } } });
  for (const kind of ['notification-test', 'reading-reminder']) {
    const result = await handler(notification({ kind }));
    assert.equal(result.shouldPlaySound, true);
    assert.equal(result.shouldShowBanner, true);
  }
  assert.equal((await handler(notification({}))).shouldPlaySound, false);
  assert.equal((await handler(notification({}))).shouldShowBanner, false);
  const other = await handler(notification({ kind: 'notification-test', targetUid: 'beta' }));
  assert.equal(other.shouldPlaySound, false); assert.equal(other.shouldShowList, false);
  await act(async () => root.unmount());
  assert.equal((await handler(notification({ kind: 'reading-reminder' }))).shouldPlaySound, false);
});
test('Android registers its FCM token, stays registered while closed, and refreshes after returning online', async () => {
  let state, appState, tokenChanged; let offline = true;
  const requests = [], values = new Map(), user = { uid: 'alpha', getIdToken: async () => 'bearer' };
  const subscription = () => ({ remove() {} });
  const module = load('src/providers/Push.tsx', {
    react: React, 'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': { Platform: { OS: 'android' }, AppState: { addEventListener: (_name, callback) => { appState = callback; return subscription(); } } },
    'expo-notifications': { AndroidImportance: {}, AndroidNotificationVisibility: {}, setNotificationHandler() {}, setNotificationChannelAsync: async () => {},
      getPermissionsAsync: async () => ({ granted: true }), getDevicePushTokenAsync: async () => ({ data: 'native-fcm-token' }),
      getExpoPushTokenAsync: async () => { throw Error('Android should not need an Expo token'); },
      addNotificationResponseReceivedListener: subscription, addPushTokenListener: callback => { tokenChanged = callback; return subscription(); }, getLastNotificationResponseAsync: async () => null, setBadgeCountAsync: async () => {} },
    'expo-device': { isDevice: true }, 'expo-constants': {},
    '@react-native-async-storage/async-storage': { getItem: async key => values.get(key) || null, setItem: async (key, value) => { values.set(key, value); } },
    'expo-crypto': { randomUUID: () => 'installation_id_123456789' },
    'expo-router': { router: { push() {} }, usePathname: () => '/notifications' },
    '@/lib/firebase': { firebase: () => ({ auth: { currentUser: user } }) },
    '@/lib/api': { api: async (path, body) => { requests.push({ path, body }); if (offline) throw Error('offline'); return body ? {} : { enabled: true, lastDelivery: null }; } },
    '@/lib/config': { API_ORIGIN: 'https://www.ileotaku.com' }, '@/lib/appLinks': { appDestination: value => value }, '@/lib/pushErrors': { pushError: String },
    './Session': { useSession: () => ({ user }) }, './Social': { useSocial: () => ({ unread: 0, alerts: 0 }) },
    '@/lib/notificationActions': actions,
  });
  function Probe() { state = module.usePush(); return null; }
  let root; await act(async () => { root = create(React.createElement(module.PushProvider, null, React.createElement(Probe))); });
  assert.equal(state.enabled, false); assert.match(state.error, /offline/);
  offline = false; await act(async () => { appState('active'); });
  assert.equal(state.enabled, true);
  const registrations = () => requests.filter(item => item.path.endsWith('/register'));
  assert.equal(registrations().at(-1).body.provider, 'fcm'); assert.equal(registrations().at(-1).body.token, 'native-fcm-token');
  assert.equal(registrations().at(-1).body.soundVersion, 3, 'The server sends Reply-ready DMs and branded channels only to builds that create them');
  const before = requests.length; await act(async () => { appState('background'); }); assert.equal(requests.length, before);
  await act(async () => { tokenChanged(); }); assert.equal(registrations().length, 3);
  await act(async () => { await state.test(); });
  assert.equal(requests.at(-1).path, '/api/notifications/native/test'); assert.match(state.testResult, /15 seconds/);
  await act(async () => root.unmount());
  assert.equal(registrations().some(item => item.body.enabled === false), false);
});

test('Reply and Mark as read never open a screen, and only the open app handles them itself', async () => {
  let respond; const pushed = []; const user = { uid: 'alpha' }; const subscription = () => ({ remove() {} });
  const appState = { currentState: 'active', addEventListener: subscription };
  const { PushProvider } = load('src/providers/Push.tsx', {
    react: React, 'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': { Platform: { OS: 'android' }, AppState: appState },
    'expo-notifications': { setNotificationHandler() {}, addNotificationResponseReceivedListener: callback => { respond = callback; return subscription(); }, addPushTokenListener: subscription, getLastNotificationResponseAsync: async () => ({ actionIdentifier: 'reply', userText: 'replayed', notification: { request: { identifier: 'dm-c1', content: { data: { targetUid: 'alpha', conversationId: 'c1' } } } } }) },
    'expo-device': { isDevice: true }, 'expo-constants': {},
    '@react-native-async-storage/async-storage': { getItem: async () => 'false', setItem: async () => {} },
    'expo-crypto': { randomUUID: () => 'installation' },
    'expo-router': { router: { push: path => pushed.push(path) }, usePathname: () => '/home' },
    '@/lib/firebase': { firebase: () => ({ auth: { currentUser: user } }) },
    '@/lib/api': { api: async () => ({}) }, '@/lib/config': { API_ORIGIN: 'https://www.ileotaku.com' },
    '@/lib/appLinks': { appDestination: value => value }, '@/lib/pushErrors': { pushError: String },
    './Session': { useSession: () => ({ user }) }, './Social': { useSocial: () => ({ unread: 0, alerts: 0 }) },
    '@/lib/notificationActions': actions,
  });
  quick.length = 0;
  let root; await act(async () => { root = create(React.createElement(PushProvider)); });
  assert.equal(quick.length, 0, 'A reply the background task already sent is not sent again on the next launch');
  const response = (actionIdentifier, targetUid = 'alpha') => ({ actionIdentifier, userText: 'on my way', notification: { request: { identifier: 'dm-c1', content: { data: { targetUid, conversationId: 'c1', url: '/messages?open=c1' } } } } });
  await act(async () => { respond(response('reply')); });
  assert.equal(quick.length, 1); assert.deepEqual(pushed, [], 'Replying does not open the chat');
  await act(async () => { respond(response('read', 'beta')); });
  assert.equal(quick.length, 1, 'Another account on this phone cannot act on the notification');
  appState.currentState = 'background';
  await act(async () => { respond(response('read')); });
  assert.equal(quick.length, 1, 'In the background the task handles it, so the listener stays out');
  await act(async () => root.unmount());
});
