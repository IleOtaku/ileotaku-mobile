const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { act, create } = require('react-test-renderer');
const { load } = require('./test-support.cjs');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const access = load('src/lib/adminAccess.ts').adminAccess;
function overview(data = null) {
  const loaded = [];
  const mocks = {
    react: React, 'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': { View: 'View', Text: 'Text' },
    '@expo/vector-icons/Ionicons': { __esModule: true, default: 'Icon' },
    'firebase/firestore': { collection: () => ({}), getCountFromServer: async () => ({ data: () => ({ count: 0 }) }), query: () => ({}), where: () => ({}) },
    '@/hooks/useLoad': { useLoad: (loader, key) => { loaded.push(key); return { data, loading: !data, error: '', reload: async () => {} }; } },
    '@/lib/api': { api: async () => ({}) }, '@/lib/firebase': { firebase: () => ({ db: {} }) },
    '@/lib/adminAccess': {}, '@/lib/theme': load('src/lib/theme.ts'),
    '@/components/Motion': { MotionPressable: 'Button' }, '@/components/ui': { Label: 'Label', type: { small: {} } },
    '@/components/admin/AdminQueues': { naira: kobo => `₦${Math.round(kobo / 100).toLocaleString()}` },
  };
  return { ...load('src/components/admin/AdminOverview.tsx', mocks), loaded };
}
const profile = adminType => ({ uid: 'staff', isAdmin: true, adminType });

test('Each staff role sees only the control-room sections its server routes allow', () => {
  const { sectionsFor } = overview();
  const ids = role => [...sectionsFor(access(profile(role))).map(section => section.id)];
  assert.deepEqual(ids('accountant'), ['Finance', 'Payments', 'Payouts']);
  assert.deepEqual(ids('community'), ['Reports']);
  assert.deepEqual(ids('technical'), ['Feedback', 'Diagnostics', 'Maintenance']);
  const sub = ids('sub');
  for (const id of ['Works', 'Ratings', 'People', 'Anti-cheat', 'Age', 'Diagnostics', 'Usage']) assert.ok(sub.includes(id), id);
  for (const id of ['Appeals', 'Broadcast', 'Finance', 'Payouts']) assert.ok(!sub.includes(id), id);
  assert.equal(ids('super').length, 17);
  assert.equal(sectionsFor(access({ ...profile('super'), isBanned: true })).length, 0);
});

test('Overview totals waiting work, keeps diagnostics out of the alarm and opens a section in one tap', async () => {
  const { AdminOverview } = overview({ counts: { Works: 2, Reports: 3, Diagnostics: 1150, Appeals: 1 }, pulse: { users: 6, cashThisMonthKobo: 750000 } });
  const opened = []; let root;
  await act(async () => { root = create(React.createElement(AdminOverview, { uid: 'staff', access: access(profile('super')), open: id => opened.push(id), reloadKey: 0 })); });
  const text = root.root.findAllByType('Text').map(node => [].concat(node.props.children).join(''));
  assert.ok(text.includes('6'), 'waiting total excludes the 1150 error logs');
  assert.ok(text.includes('₦7,500'));
  assert.ok(text.includes('999+'));
  const tiles = root.root.findAllByType('Button');
  const works = tiles.find(node => node.props.accessibilityLabel.startsWith('Works, 2 waiting'));
  assert.ok(works);
  await act(async () => works.props.onPress());
  assert.deepEqual(opened, ['Works']);
});
