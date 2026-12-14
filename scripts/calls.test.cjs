const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./test-support.cjs');
function fixture() {
  const data = new Map(), listeners = new Map(), peers = [], tracks = [], messages = [], candidates = [], updates = [];
  const activity = load('src/lib/audioActivity.ts');
  const path = (...args) => args.filter(x => typeof x === 'string' || x?.path).map(x => typeof x === 'string' ? x : x.path).join('/');
  const snap = ref => ({ exists: () => data.has(ref.path), data: () => data.get(ref.path), docChanges: () => [] });
  const emit = ref => listeners.get(ref)?.forEach(callback => callback(snap({ path: ref })));
  class Stream { constructor() { this.tracks = []; } addTrack(track) { this.tracks.push(track); } getTracks() { return this.tracks; } getAudioTracks() { return this.tracks.filter(x => x.kind === 'audio'); } getVideoTracks() { return this.tracks.filter(x => x.kind === 'video'); } toURL() { return 'stream://native'; } }
  class Peer {
    constructor() { this.events = {}; this.connectionState = 'new'; this.ice = []; peers.push(this); }
    addEventListener(key, callback) { this.events[key] = callback; }
    async createOffer() { this.events.icecandidate?.({ candidate: { toJSON: () => ({ candidate: 'local-ice' }) } }); return { type: 'offer', sdp: 'opus' }; }
    async createAnswer() { return { type: 'answer', sdp: 'answer' }; }
    async setLocalDescription(value) { this.localDescription = value; }
    async setRemoteDescription(value) { this.remoteDescription = value; }
    async addIceCandidate(value) { assert.ok(this.remoteDescription, 'ICE must wait for the remote description'); this.ice.push(value); }
    addTrack() {} close() { this.closed = true; }
    createDataChannel(label, init) { this.channel = { label, init, readyState: 'connecting', sent: [], send(value) { this.sent.push(JSON.parse(value)); }, close() { this.readyState = 'closed'; } }; return this.channel; }
  }
  let openMedia = async () => { const stream = new Stream(), track = { id: 'microphone', kind: 'audio', enabled: true, stopped: false, stop() { this.stopped = true; } }; tracks.push(track); stream.addTrack(track); return stream; };
  const firestore = {
    doc: (...args) => ({ path: path(...args) }), collection: (...args) => ({ path: path(...args) }),
    async setDoc(ref, value) { data.set(ref.path, value); emit(ref.path); },
    async updateDoc(ref, value) { data.set(ref.path, { ...data.get(ref.path), ...value }); emit(ref.path); },
    async addDoc(ref, value) { assert.ok(data.has(ref.path.split('/').slice(0, 2).join('/')), 'A call must exist before its ICE candidates'); candidates.push({ ref: ref.path, value }); },
    onSnapshot(ref, callback) { const set = listeners.get(ref.path) || new Set(); listeners.set(ref.path, set); set.add(callback); callback(snap(ref)); return () => set.delete(callback); },
    async runTransaction(_db, fn) { const changes = []; const result = await fn({ get: async ref => snap(ref), update: (ref, value) => changes.push([ref, value]) }); for (const [ref, value] of changes) { data.set(ref.path, { ...data.get(ref.path), ...value }); emit(ref.path); } return result; },
  };
  const audio = { configureAudio: async () => {}, startAudioSession: async () => {}, stopAudioSession: async () => {}, getAudioOutputs: async () => ['earpiece', 'speaker', 'bluetooth'], selectAudioOutput: async id => updates.push({ route: id }) };
  const module = load('src/lib/callEngine.native.ts', {
    'react-native': { Platform: { OS: 'android' }, PermissionsAndroid: { PERMISSIONS: { RECORD_AUDIO: 'audio', CAMERA: 'camera' }, RESULTS: { GRANTED: 'yes' }, requestMultiple: async keys => Object.fromEntries(keys.map(key => [key, 'yes'])) }, DeviceEventEmitter: { emit() {} } },
    '@livekit/react-native': { AudioSession: audio, registerGlobals() {} },
    '@livekit/react-native-webrtc': { MediaStream: Stream, RTCPeerConnection: Peer, RTCSessionDescription: class { constructor(value) { Object.assign(this, value); } }, mediaDevices: { getUserMedia: (...args) => openMedia(...args) } },
    'livekit-client': { AudioPresets: { speech: {} }, RoomEvent: {}, Room: class {} },
    'firebase/firestore': firestore, 'expo-audio': { AudioModule: {} }, './api': { api: async () => ({ iceServers: [{ urls: 'stun:example.test' }] }) }, './audioActivity': activity,
    './firebase': { firebase: () => ({ db: {} }) }, './messages': { addSystemMessage: async (_id, message) => messages.push(message) }, './notifications': { createNotification: async () => {} }, '@/shared/webTypes': { NotificationType: { INCOMING_CALL: 'INCOMING_CALL' } },
  }, { setTimeout: () => 1, clearTimeout() {} });
  const options = { id: 'test-call', uid: 'alice', other: 'bob', conversationId: 'alice_bob', name: 'Alice', mode: 'audio', changed: update => updates.push(update) };
  return { module, options, data, peers, tracks, candidates, updates, messages, activity, setOpenMedia: fn => openMedia = fn, emit, listeners };
}
test('Native calls publish an offer before ICE, buffer remote ICE until the answer, and report real media connection', async () => {
  const f = fixture(), engine = f.module.createCallEngine(f.options); await engine.open();
  assert.equal(f.data.get('calls/test-call').status, 'ringing'); assert.equal(f.candidates.length, 1);
  f.listeners.get('calls/test-call/calleeCandidates').forEach(callback => callback({ docChanges: () => [{ type: 'added', doc: { data: () => ({ candidate: 'remote-ice' }) } }] }));
  assert.equal(f.peers[0].ice.length, 0);
  f.data.set('calls/test-call', { ...f.data.get('calls/test-call'), status: 'active', answer: { type: 'answer', sdp: 'remote' } }); f.emit('calls/test-call');
  await new Promise(resolve => setImmediate(resolve)); assert.equal(f.peers[0].ice.length, 1);
  f.peers[0].connectionState = 'connected'; f.peers[0].events.connectionstatechange(); assert.ok(f.updates.some(update => update.status === 'connected'));
  await engine.dispose(); assert.ok(f.tracks.every(track => track.stopped)); assert.equal(f.activity.audioActivity(), undefined);
});
test('A call cancelled while microphone access is pending never rings or leaves a live microphone', async () => {
  const f = fixture(); let resolve; f.setOpenMedia(() => new Promise(done => resolve = done));
  const engine = f.module.createCallEngine(f.options), opening = engine.open(); while (!resolve) await Promise.resolve(); await engine.end();
  const track = { kind: 'audio', id: 'late', stopped: false, stop() { this.stopped = true; } }; resolve({ getTracks: () => [track], getAudioTracks: () => [track], getVideoTracks: () => [] });
  await assert.rejects(opening, /cancelled/); assert.equal(track.stopped, true); assert.equal(f.data.size, 0); assert.equal(f.activity.audioActivity(), undefined);
});
test('A stale or already answered incoming call cannot overwrite its final state', async () => {
  const f = fixture(), call = { callId: 'test-call', callerUid: 'bob', calleeUid: 'alice', status: 'ended', startedAt: new Date().toISOString(), offer: { type: 'offer', sdp: 'old' } }; f.data.set('calls/test-call', call);
  const engine = f.module.createCallEngine({ ...f.options, incoming: call }); await assert.rejects(engine.open(), /already ended/);
  assert.equal(f.data.get('calls/test-call').status, 'ended'); assert.equal(f.activity.audioActivity(), undefined); assert.ok(f.tracks.every(track => track.stopped));
});
test('Mute and native audio routing work independently and ending disposes all listeners', async () => {
  const f = fixture(), engine = f.module.createCallEngine(f.options); await engine.open(); await engine.mute(true); assert.equal(f.tracks[0].enabled, false); await engine.mute(false); assert.equal(f.tracks[0].enabled, true); await engine.route('bluetooth'); assert.ok(f.updates.some(update => update.route === 'bluetooth'));
  await engine.end(); assert.equal(f.data.get('calls/test-call').status, 'ended'); assert.ok(f.peers[0].closed); assert.ok([...f.listeners.values()].every(listeners => listeners.size === 0)); assert.equal(f.messages.length, 1, 'A local hangup must retain its call summary after listeners are removed');
});
test('Recording and calling hold exclusive audio ownership; a stale release cannot clear a newer owner', () => { const { claimAudio, audioActivity } = load('src/lib/audioActivity.ts'); const release = claimAudio('recording'); assert.throws(() => claimAudio('call'), /voice note/); release(); const call = claimAudio('call'); release(); assert.equal(audioActivity(), 'call'); call(); assert.equal(audioActivity(), undefined); });

test('Video calls interoperate with the website: kind is written, camera state is shared, and the remote camera state is followed', async () => {
  const f = fixture();
  f.setOpenMedia(async () => {
    const stream = { tracks: [], getTracks() { return this.tracks; }, getAudioTracks() { return this.tracks.filter(x => x.kind === 'audio'); }, getVideoTracks() { return this.tracks.filter(x => x.kind === 'video'); }, toURL: () => 'stream://local' };
    for (const kind of ['audio', 'video']) { const track = { id: kind, kind, enabled: true, stopped: false, stop() { this.stopped = true; } }; f.tracks.push(track); stream.tracks.push(track); }
    return stream;
  });
  const engine = f.module.createCallEngine({ ...f.options, mode: 'video' }); await engine.open();
  const call = f.data.get('calls/test-call');
  assert.equal(call.kind, 'video', 'the website reads kind'); assert.equal(call.mode, 'video');
  const channel = f.peers[0].channel;
  assert.equal(channel.label, 'control'); assert.deepEqual({ ...channel.init }, { negotiated: true, id: 0 }, 'must match the website\'s negotiated channel');
  channel.readyState = 'open'; channel.onopen();
  assert.deepEqual({ ...channel.sent.at(-1) }, { t: 'state', camera: true, muted: false });
  engine.camera(false); assert.deepEqual({ ...channel.sent.at(-1) }, { t: 'state', camera: false, muted: false });
  await engine.mute(true); assert.deepEqual({ ...channel.sent.at(-1) }, { t: 'state', camera: false, muted: true });
  channel.onmessage({ data: JSON.stringify({ t: 'state', camera: false, muted: false }) });
  assert.ok(f.updates.some(update => update.remoteCameraOff === true));
  channel.onmessage({ data: JSON.stringify({ t: 'state', camera: true }) });
  assert.equal(f.updates.filter(update => 'remoteCameraOff' in update).at(-1).remoteCameraOff, false);
  channel.onmessage({ data: 'not json' });
  await engine.dispose(); assert.equal(channel.readyState, 'closed');
});
test('A call placed from the website rings as video in the app', () => {
  const { callMode } = load('src/lib/callTypes.ts', { '@/shared/webTypes': {} });
  assert.equal(callMode({ kind: 'video' }), 'video'); assert.equal(callMode({ mode: 'video' }), 'video');
  assert.equal(callMode({ kind: 'voice' }), 'audio'); assert.equal(callMode({}), 'audio'); assert.equal(callMode(undefined), 'audio');
});
