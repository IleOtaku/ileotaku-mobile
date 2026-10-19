const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { create, act } = require('react-test-renderer');
const { load } = require('./test-support.cjs');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
test('Local sound tests and reminders play in the foreground without duplicate remote sounds or cross-account alerts', async () => {
  let handler;
  const user = { uid: 'alpha' };
  const subscription = () => ({ remove() {} });
  const { PushProvider } = load('src/providers/Push.tsx', {
    react: React, 'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': { Platform: { OS: 'android' } },
    'expo-notifications': { AndroidImportance: {}, AndroidNotificationVisibility: {}, setNotificationHandler: value => { handler = value.handleNotification; }, addNotificationResponseReceivedListener: subscription, addPushTokenListener: subscription, getLastNotificationResponseAsync: async () => null },
    'expo-device': { isDevice: true }, 'expo-constants': {},
    '@react-native-async-storage/async-storage': { getItem: async () => 'false' },
    'expo-crypto': { randomUUID: () => 'installation' },
    'expo-router': { router: { push() {} }, usePathname: () => '/notifications' },
    '@/lib/firebase': { firebase: () => ({ auth: { currentUser: user } }) },
    '@/lib/api': { api: async () => ({}) }, '@/lib/config': { API_ORIGIN: 'https://www.ileotaku.com' },
    '@/lib/appLinks': { appDestination: value => value }, '@/lib/pushErrors': { pushError: String },
    './Session': { useSession: () => ({ user }) }, './Social': { useSocial: () => ({ unread: 0, alerts: 0 }) },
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
