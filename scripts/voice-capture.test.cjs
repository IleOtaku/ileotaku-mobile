const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./test-support.cjs');
const { VoiceCapture } = load('src/lib/voiceCapture.ts');
const deferred = () => { let resolve; const promise = new Promise(r => resolve = r); return { promise, resolve }; };
function fixture(overrides = {}) {
  const events = [], ready = [], changed = []; let duration = 0, recording = false;
  const port = { permission: async () => true, prepare: async () => { events.push('prepare'); }, record: () => { recording = true; events.push('record'); }, pause: () => { recording = false; events.push('pause'); }, status: () => ({ durationMillis: duration, isRecording: recording, metering: -20 }), stop: async () => { events.push('stop'); recording = false; duration = 0; }, uri: () => 'file://capture.m4a', input: () => 'Headset', retain: uri => { events.push('retain'); return uri + '.retained'; }, remove: () => events.push('remove'), release: async () => { events.push('release'); }, ...overrides };
  const capture = new VoiceCapture(port, state => changed.push(state), attachment => { events.push('ready'); ready.push(attachment); });
  return { capture, events, ready, changed, setDuration: value => duration = value };
}
test('A quick release while Android permission is pending never starts a late recording', async () => {
  const grant = deferred(), f = fixture({ permission: () => grant.promise });
  const start = f.capture.begin(), cancelled = f.capture.finish();
  grant.resolve(true); await Promise.all([start, cancelled]);
  assert.equal(f.capture.state.phase, 'idle'); assert.equal(f.events.includes('record'), false); assert.equal(f.ready.length, 0);
});
test('Locked recording pauses/resumes, reads final native duration and releases audio before a single playable preview', async () => {
  const f = fixture(); await f.capture.begin(); f.capture.lock(); f.setDuration(2300); f.capture.sample(); f.capture.pause();
  assert.equal(f.capture.state.phase, 'paused'); f.capture.resume(); assert.equal(f.capture.state.phase, 'locked');
  f.setDuration(4200); const first = f.capture.finish(), second = f.capture.finish(); assert.equal(first, second); await first;
  assert.equal(f.ready.length, 1); assert.equal(f.ready[0].duration, 4.2); assert.equal(f.ready[0].mimeType, 'audio/mp4'); assert.ok(f.ready[0].waveform.length > 0);
  assert.ok(f.events.indexOf('release') < f.events.indexOf('ready')); assert.equal(f.events.filter(x => x === 'stop').length, 1);
});
test('Denying permission and empty/too-short captures surface retryable errors without sending', async () => {
  const denied = fixture({ permission: async () => false }); await denied.capture.begin(); assert.match(denied.capture.state.error, /Microphone access/); assert.equal(denied.ready.length, 0);
  const short = fixture(); await short.capture.begin(); short.setDuration(100); await short.capture.finish(); assert.equal(short.capture.state.phase, 'error'); assert.equal(short.ready.length, 0); assert.ok(short.events.includes('remove'));
});
test('Cancelling during preparation prevents overlapping starts and cleans the prepared microphone', async () => {
  const prepared = deferred(), f = fixture({ prepare: () => prepared.promise }); const started = f.capture.begin(); await Promise.resolve();
  const cancel = f.capture.cancel(); await f.capture.begin(); prepared.resolve(); await Promise.all([started, cancel]);
  assert.equal(f.events.includes('record'), false); assert.equal(f.capture.state.phase, 'idle'); assert.equal(f.ready.length, 0);
});
test('Background interruption stages recorded speech; unmount never delivers a late preview', async () => {
  const f = fixture(); await f.capture.begin(true); f.setDuration(1600); await f.capture.interrupt(); assert.equal(f.ready.length, 1);
  const stopped = deferred(), gone = fixture({ stop: () => stopped.promise }); await gone.capture.begin(); gone.setDuration(1200); const finishing = gone.capture.finish(), disposed = gone.capture.dispose(); stopped.resolve(); await Promise.all([finishing, disposed]); assert.equal(gone.ready.length, 0);
});
test('A privacy-muted microphone never becomes a silent outgoing voice note', async () => {
  const f = fixture({ status: () => ({ durationMillis: 2400, isRecording: true, metering: -160 }) });
  await f.capture.begin(true);
  for (let i = 0; i < 12; i++) f.capture.sample();
  await f.capture.finish();
  assert.equal(f.ready.length, 0);
  assert.match(f.capture.state.error, /No microphone signal/);
  assert.ok(f.events.includes('remove'));
  assert.ok(f.events.includes('release'));
});
test('Quiet speech is preserved, while a native recorder that fails to start is released', async () => {
  const quiet = fixture({ status: () => ({ durationMillis: 2500, isRecording: true, metering: -78 }) });
  await quiet.capture.begin(); for (let i = 0; i < 10; i++) quiet.capture.sample(); await quiet.capture.finish();
  assert.equal(quiet.ready.length, 1);
  const stopped = fixture({ status: () => ({ durationMillis: 0, isRecording: false }) });
  await stopped.capture.begin(); assert.equal(stopped.capture.state.phase, 'error'); assert.match(stopped.capture.state.error, /did not start/); assert.ok(stopped.events.includes('release'));
});
test('A delayed native copy finishes before the source is removed or a preview is handed off', async () => {
  const copy = deferred();
  const f = fixture({ retain: () => copy.promise });
  await f.capture.begin(); f.setDuration(2000);
  const finishing = f.capture.finish();
  for (let i = 0; i < 8; i++) await Promise.resolve();
  assert.equal(f.capture.state.phase, 'finishing');
  assert.equal(f.events.includes('remove'), false, 'the native recorder source must survive the copy');
  assert.equal(f.ready.length, 0, 'an unfinished file cannot reach the player');
  copy.resolve('file:///ready.m4a'); await finishing;
  assert.equal(f.ready[0].uri, 'file:///ready.m4a');
  assert.equal(f.events.filter(value => value === 'remove').length, 1);
});
test('Failed copies never create a preview; leaving during a copy removes the completed private recording', async () => {
  const failed = fixture({ retain: async () => { throw Error('Disk is full'); } });
  await failed.capture.begin(); failed.setDuration(2000); await failed.capture.finish();
  assert.equal(failed.ready.length, 0); assert.match(failed.capture.state.error, /Disk is full/);
  assert.ok(failed.events.includes('release'));
  const copy = deferred(), removed = [], gone = fixture({ retain: () => copy.promise, remove: uri => removed.push(uri) });
  await gone.capture.begin(); gone.setDuration(2000); const finishing = gone.capture.finish();
  for (let i = 0; i < 8; i++) await Promise.resolve();
  const disposed = gone.capture.dispose(); copy.resolve('file:///ready.m4a');
  await Promise.all([finishing, disposed]);
  assert.equal(gone.ready.length, 0);
  assert.deepEqual(removed, ['file://capture.m4a', 'file:///ready.m4a']);
});
