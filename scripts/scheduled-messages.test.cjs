const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./test-support.cjs');
const same = (a, b) => assert.equal(JSON.stringify(a), JSON.stringify(b));

function harness() {
  const calls = [];
  const api = async (...args) => { calls.push(args); return { item: { id: 's1' }, items: [], sent: 1, success: true }; };
  const lib = load('src/lib/scheduledMessages.ts', { './api': { api } });
  return { lib, calls };
}

test('Schedule presets are always in the future and tonight disappears once it is close', () => {
  const { lib } = harness();
  const morning = new Date(2026, 11, 15, 9, 0);
  const presets = lib.schedulePresets(morning);
  same(presets.map(p => p.label), ['In 1 hour', 'Tonight · 8 PM', 'Tomorrow · 9 AM', 'Tomorrow · 8 PM']);
  for (const preset of presets) assert.ok(preset.at.getTime() - morning.getTime() >= 60_000);
  const late = lib.schedulePresets(new Date(2026, 11, 15, 19, 45));
  assert.equal(late.some(p => p.label.startsWith('Tonight')), false);
});

test('Custom times must be at least a minute ahead and within a year', () => {
  const { lib } = harness();
  const now = new Date(2026, 11, 15, 9, 0);
  assert.equal(lib.customTime(1, 7, 30, now).getHours(), 7);
  assert.throws(() => lib.customTime(0, 9, 0, now), /a minute from now/);
  assert.throws(() => lib.customTime(0, 8, 0, now), /a minute from now/);
  assert.throws(() => lib.customTime(0, 24, 0, now), /valid time/);
  assert.throws(() => lib.customTime(400, 9, 0, now), /within the next year/);
  assert.throws(() => lib.checkSendTime(new Date(now.getTime() + 366 * 86400_000), now), /a year ahead/);
});

test('Schedule, list, cancel and release reach the server with the right shapes', async () => {
  const { lib, calls } = harness();
  const at = new Date('2027-01-01T10:00:00.000Z');
  await lib.scheduleMessage('c1', 'hi', at, { mode: 'view_once', viewCount: 0 });
  same(calls[0].slice(0, 2), ['/api/dms/scheduled', { conversationId: 'c1', text: 'hi', sendAt: at.toISOString(), viewSettings: { mode: 'view_once', viewCount: 0 } }]);
  await lib.scheduleMessage('c1', 'plain', at);
  assert.equal('viewSettings' in calls[1][1], false);
  await lib.listScheduled('c/1');
  assert.equal(calls[2][0], '/api/dms/scheduled?conversationId=c%2F1');
  assert.equal(calls[2][1], undefined);
  await lib.cancelScheduled('s1');
  assert.equal(calls[3][0], '/api/dms/scheduled?id=s1');
  assert.equal(calls[3][4], 'DELETE');
  await lib.releaseScheduled();
  await lib.releaseScheduled('s1');
  same(calls[4].slice(0, 2), ['/api/dms/scheduled/release', {}]);
  same(calls[5].slice(0, 2), ['/api/dms/scheduled/release', { id: 's1' }]);
});

test('Send times read as Today, Tomorrow or a date', () => {
  const { lib } = harness();
  const now = new Date(2026, 11, 15, 9, 0);
  assert.match(lib.formatSendTime(new Date(2026, 11, 15, 20, 0), now), /^Today · /);
  assert.match(lib.formatSendTime(new Date(2026, 11, 16, 9, 0).toISOString(), now), /^Tomorrow · /);
  assert.doesNotMatch(lib.formatSendTime(new Date(2026, 11, 20, 9, 0), now), /Today|Tomorrow/);
});
