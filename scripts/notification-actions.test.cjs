const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { load } = require('./test-support.cjs');

function harness({ uid = 'alpha', sendFails = false } = {}) {
  const calls = { sent: [], read: [], dismissed: [], scheduled: [], channels: [], deleted: [], categories: [], tasks: [], defined: {} };
  const Notifications = {
    AndroidImportance: { HIGH: 4, MAX: 5, DEFAULT: 3 }, AndroidNotificationVisibility: { PRIVATE: 0 },
    setNotificationCategoryAsync: async (id, actions) => { calls.categories.push({ id, actions }); },
    registerTaskAsync: async name => { calls.tasks.push(name); },
    setNotificationChannelAsync: async (id, channel) => { calls.channels.push({ id, ...channel }); },
    deleteNotificationChannelAsync: async id => { calls.deleted.push(id); },
    dismissNotificationAsync: async id => { calls.dismissed.push(id); },
    scheduleNotificationAsync: async request => { calls.scheduled.push(request); },
  };
  const module = load('src/lib/notificationActions.ts', {
    'expo-notifications': Notifications,
    'expo-task-manager': { isTaskDefined: name => !!calls.defined[name], defineTask: (name, fn) => { calls.defined[name] = fn; }, isTaskRegisteredAsync: async () => false },
    'expo-crypto': { CryptoDigestAlgorithm: { SHA256: 'SHA-256' }, digestStringAsync: async (_a, value) => crypto.createHash('sha256').update(value).digest('hex') },
    'react-native': { Platform: { OS: 'android' } },
    './backend': { auth: { authStateReady: async () => {}, currentUser: uid ? { uid } : null } },
    './messages': {
      sendDM: async (...args) => { if (sendFails) throw Error('blocked'); calls.sent.push(args); },
      markDMRead: async (...args) => { calls.read.push(args); },
    },
  }, { Promise });
  return { module, calls };
}
const response = (actionIdentifier, userText, data = {}) => ({ actionIdentifier, userText, notification: { date: 1765800000000, request: { identifier: 'dm-c1', content: { title: 'Ada', data: { targetUid: 'alpha', conversationId: 'c1', ...data } } } } });

test('Reply from the notification sends once, marks the chat read and clears the notification', async () => {
  const { module, calls } = harness();
  assert.equal(await module.handleNotificationAction(response('reply', '  on my way  ')), true);
  assert.equal(calls.sent.length, 1);
  const [conversationId, uid, text, options, id] = calls.sent[0];
  assert.deepEqual([conversationId, uid, text, options], ['c1', 'alpha', 'on my way', undefined]);
  assert.match(id, /^nr-[0-9a-f]{40}$/, 'A stable message id makes a repeated delivery harmless');
  assert.deepEqual(calls.read, [['c1', 'alpha']]);
  assert.deepEqual(calls.dismissed, ['dm-c1']);
  await module.handleNotificationAction(response('reply', '  on my way  '));
  assert.equal(calls.sent.length, 1, 'The task and the listener seeing one tap send one message');
  const again = harness();
  await again.module.handleNotificationAction(response('reply', '  on my way  '));
  assert.equal(again.calls.sent[0][4], id, 'Even in a fresh process the same tap maps to the same message id');
});
test('Mark as read clears the unread count without sending', async () => {
  const { module, calls } = harness();
  await module.handleNotificationAction(response('read'));
  assert.equal(calls.sent.length, 0); assert.deepEqual(calls.read, [['c1', 'alpha']]); assert.deepEqual(calls.dismissed, ['dm-c1']);
  assert.equal(await module.handleNotificationAction({ ...response('expo.modules.notifications.actions.DEFAULT') }), false, 'An ordinary tap is left to open the chat');
});
test('A reply that cannot be sent says so instead of leaving a spinner, and other accounts are refused', async () => {
  const failing = harness({ sendFails: true });
  await failing.module.handleNotificationAction(response('reply', 'hi'));
  assert.equal(failing.calls.dismissed.length, 0);
  assert.equal(failing.calls.scheduled[0].identifier, 'dm-c1');
  assert.match(failing.calls.scheduled[0].content.body, /wasn’t sent/);
  assert.equal(failing.calls.scheduled[0].trigger.channelId, 'messages-v3');
  const other = harness({ uid: 'beta' });
  await other.module.handleNotificationAction(response('reply', 'hi'));
  assert.equal(other.calls.sent.length, 0, 'A notification for one account never sends as another');
  const signedOut = harness({ uid: null });
  await signedOut.module.handleNotificationAction(response('reply', 'hi'));
  assert.equal(signedOut.calls.sent.length, 0);
  const forged = harness();
  await forged.module.handleNotificationAction(response('reply', 'hi', { conversationId: '../users/alpha' }));
  assert.equal(forged.calls.sent.length, 0, 'Only a plain conversation id is accepted');
});
test('Fresh channels carry the trimmed tone, the old ones are removed, and the background task is registered', async () => {
  const { module, calls } = harness();
  await module.ensureNotificationChannels();
  assert.deepEqual(calls.channels.map(c => c.id).sort(), ['activity-v3', 'calls-v3', 'messages-v3', 'reading-v3']);
  assert.equal(calls.channels.find(c => c.id === 'activity-v3').sound, 'notification.mp3');
  assert.equal(calls.channels.find(c => c.id === 'calls-v3').sound, 'ringtone.mp3');
  assert.deepEqual(calls.deleted.sort(), ['calls', 'calls-v2', 'messages', 'messages-v2', 'reading-v2']);
  await module.registerNotificationActions();
  const dm = calls.categories.find(c => c.id === 'dm');
  assert.ok(dm.actions.find(a => a.identifier === 'reply').textInput, 'Reply has an inline text box');
  assert.ok(dm.actions.every(a => a.options.opensAppToForeground === false), 'Neither action opens the app');
  assert.deepEqual(calls.tasks, ['ileotaku-notification-action']);
  assert.equal(typeof calls.defined['ileotaku-notification-action'], 'function', 'The task is defined when the module loads');
});

test('The background task reads the pass from the raw Android bundle, where data arrives only as dataString', async () => {
  const calls = { fetched: [], dismissed: [], scheduled: [], defined: {} };
  const lib = load('src/lib/notificationActions.ts', {
    'expo-notifications': {
      AndroidImportance: {}, AndroidNotificationVisibility: {},
      dismissNotificationAsync: async id => { calls.dismissed.push(id); },
      scheduleNotificationAsync: async request => { calls.scheduled.push(request); },
    },
    'expo-task-manager': { isTaskDefined: name => !!calls.defined[name], defineTask: (name, fn) => { calls.defined[name] = fn; } },
    'expo-crypto': { CryptoDigestAlgorithm: { SHA256: 'SHA-256' }, digestStringAsync: async (_a, value) => crypto.createHash('sha256').update(value).digest('hex') },
    'react-native': { Platform: { OS: 'android' } },
    './config': { API_ORIGIN: 'https://www.ileotaku.com' },
    './backend': { auth: { authStateReady: async () => { throw Error('Firebase must not be needed'); } } },
    './messages': {},
  }, {
    Promise, AbortController, setTimeout, clearTimeout,
    fetch: async (url, init) => { calls.fetched.push({ url, body: JSON.parse(init.body) }); return { ok: true, status: 200 }; },
  });
  const pushed = { url: '/messages/c1', targetUid: 'alpha', conversationId: 'c1', replyToken: 'signed-pass' };
  // Exactly what NotificationSerializer.toBundle(response) hands TaskManager for a data-only DM push.
  const raw = (actionIdentifier, userText) => ({ actionIdentifier, userText, notification: { date: 1765800000000, request: { identifier: 'dm-c1', content: { title: 'Ada', body: 'hey', dataString: JSON.stringify(pushed) } } } });
  const task = calls.defined['ileotaku-notification-action'];
  await task({ data: raw('reply', ' on my way '), error: null });
  await task({ data: raw('read'), error: null });
  assert.equal(calls.scheduled.length, 0, 'No "wasn’t sent" / "couldn’t mark" notice');
  assert.deepEqual(calls.fetched.map(call => [call.body.token, call.body.text]), [['signed-pass', 'on my way'], ['signed-pass', undefined]]);
  assert.deepEqual(calls.dismissed, ['dm-c1', 'dm-c1']);
  assert.deepEqual(lib.notificationData({ data: { body: JSON.stringify(pushed) } }).replyToken, 'signed-pass', 'A raw FCM data bundle works too');
  assert.equal(Object.keys(lib.notificationData({ dataString: 'not json' })).length, 0);
});
