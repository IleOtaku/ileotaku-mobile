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
