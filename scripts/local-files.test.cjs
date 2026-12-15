const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./test-support.cjs');
const React = require('react');
const { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;
const { copyReadyFile } = load('src/lib/localFiles.ts');
const drain = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
function fixture() {
  const files = new Map([['file:///recorder.m4a', 'complete audio bytes']]);
  let copying = async () => {}, copies = 0, uploads = 0, truncate = false;
  class File {
    constructor(...parts) { this.uri = parts.map(value => typeof value === 'string' ? value : value.uri).join('/'); }
    get exists() { return files.has(this.uri); }
    get size() { const value = files.get(this.uri); return typeof value === 'number' ? value : value?.length || 0; }
    get extension() { return '.m4a'; }
    delete() { files.delete(this.uri); }
    async copy(target) {
      copies++; files.set(target.uri, ''); await copying();
      if (!this.exists) throw Error('source was deleted during copy');
      files.set(target.uri, truncate ? 'partial' : files.get(this.uri));
    }
    createUploadTask() {
      assert.ok(this.exists && this.size > 0); uploads++;
      return { uploadAsync: async () => ({ status: 200, body: JSON.stringify({ secure_url: 'https://res.cloudinary.com/test/video/upload/voice.m4a' }) }), release() {} };
    }
  }
  const { uploadMessageAttachment } = load('src/lib/messageMedia.ts', {
    'expo-file-system': { File, UploadType: { MULTIPART: 1 } },
    '../../config/media.public.json': { cloudName: 'test', uploadPreset: 'test' },
    './api': { api() { throw Error('Unexpected private upload'); } }, './policy': { safeMediaUrl: value => value },
    './uploadGrant': { signedUpload: async (folder, resourceType, cloud) => ({ cloud, parameters: { api_key: 'k', timestamp: '1', signature: 'sig', folder } }) },
  });
  return { File, files, get copies() { return copies; }, get uploads() { return uploads; }, delay: fn => copying = fn, truncate: () => truncate = true,
    upload: (uri, kind = 'voice') => uploadMessageAttachment('reader', 'room', { uri, kind, name: 'voice.m4a', mimeType: 'audio/mp4' }, false, new AbortController().signal, () => {}) };
}
test('Local copies are readable before preview/upload and preserve the source while native IO is pending', async () => {
  const f = fixture(); let complete;
  f.delay(() => new Promise(resolve => { complete = resolve; }));
  const source = new f.File('file:///recorder.m4a'), target = new f.File('file:///outbox.m4a');
  let ready = false;
  const pending = copyReadyFile(source, target).then(file => { ready = true; return f.upload(file.uri); });
  await drain(); assert.equal(ready, false); assert.equal(f.uploads, 0); assert.equal(source.exists, true);
  complete(); const sent = await pending;
  assert.equal(f.uploads, 1); assert.equal(sent.mediaSize, source.size); assert.equal(sent.mediaType, 'voice');
});
test('Truncated copies are discarded and a previously staged file can be retried without copying onto itself', async () => {
  const f = fixture(), source = new f.File('file:///recorder.m4a'), target = new f.File('file:///outbox.m4a');
  f.truncate(); await assert.rejects(copyReadyFile(source, target), /saved completely/);
  assert.equal(target.exists, false); assert.equal(source.exists, true);
  const retried = await copyReadyFile(source, new f.File(source.uri));
  assert.equal(retried.uri, source.uri); assert.equal(retried.size, source.size);
  assert.equal(f.copies, 1);
});
test('Missing and empty recordings are distinct from recordings that actually exceed the upload limit', async () => {
  const f = fixture(); f.files.set('file:///empty.m4a', ''); f.files.set('file:///large.m4a', 26 * 1024 ** 2);
  await assert.rejects(f.upload('file:///missing.m4a'), /recording is missing or empty/i);
  await assert.rejects(f.upload('file:///empty.m4a'), /recording is missing or empty/i);
  await assert.rejects(f.upload('file:///large.m4a'), /under 25 MB/);
  assert.equal(f.uploads, 0);
});
test('The mounted outbox waits for its real attachment preparation before uploading a recorded voice note', async () => {
  const f = fixture(), stored = new Map(); let complete, current, sent = 0;
  f.delay(() => new Promise(resolve => { complete = resolve; }));
  class Directory {
    constructor(...parts) { this.uri = parts.map(value => typeof value === 'string' ? value : value.uri).join('/'); }
    create() {}
  }
  const module = load('src/providers/Outbox.tsx', {
    react: React, 'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': { AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) } },
    '@react-native-async-storage/async-storage': { getItem: async key => stored.get(key) || null, setItem: async (key, value) => { stored.set(key, value); } },
    'expo-file-system': { File: f.File, Directory, Paths: { document: 'file:///documents' } },
    '@/lib/outboxCore': load('src/lib/outboxCore.ts'), '@/lib/localFiles': { copyReadyFile },
    '@/lib/messageMedia': { uploadMessageAttachment: (_uid, _conversation, attachment) => f.upload(attachment.uri) },
    '@/lib/messages': { sendDM: async () => { sent++; } },
    '@/lib/scheduledMessages': { releaseScheduled: async () => ({ sent: 0 }) },
    '@/lib/firebase': { firebase: () => ({ auth: { currentUser: { uid: 'reader' } } }) },
    './Session': { useSession: () => ({ user: { uid: 'reader' } }) },
  }, { setInterval, clearInterval });
  function Probe() { current = module.useOutbox(); return null; }
  let root;
  try {
    await act(async () => { root = create(React.createElement(module.OutboxProvider, null, React.createElement(Probe))); });
    await act(async () => { current.enqueue({ id: 'voice', conversationId: 'room', senderId: 'reader', text: '', createdAt: new Date().toISOString(), options: {}, attachment: { uri: 'file:///recorder.m4a', name: 'voice.m4a', mimeType: 'audio/mp4', kind: 'voice' } }); await drain(); });
    assert.equal(current.items[0].status, 'saving'); assert.equal(f.uploads, 0); assert.equal(sent, 0);
    await act(async () => { complete(); for (let i = 0; i < 70; i++) await Promise.resolve(); });
    assert.equal(f.uploads, 1); assert.equal(sent, 1); assert.equal(current.items.length, 0);
  } finally { if (root) await act(async () => root.unmount()); }
});
test('View-once text goes to the server first and the message itself never carries the words', async () => {
  const f = fixture(), stored = new Map(), order = [];
  let current;
  class Directory { constructor(...parts) { this.uri = parts.map(value => typeof value === 'string' ? value : value.uri).join('/'); } create() {} }
  const module = load('src/providers/Outbox.tsx', {
    react: React, 'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': { AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) } },
    '@react-native-async-storage/async-storage': { getItem: async key => stored.get(key) || null, setItem: async (key, value) => { stored.set(key, value); } },
    'expo-file-system': { File: f.File, Directory, Paths: { document: 'file:///documents' } },
    '@/lib/outboxCore': load('src/lib/outboxCore.ts'), '@/lib/localFiles': { copyReadyFile },
    '@/lib/messageMedia': { uploadMessageAttachment: async () => ({}), storePrivateText: async (...args) => { order.push(['store', ...args]); } },
    '@/lib/messages': { sendDM: async (...args) => { order.push(['send', ...args]); } },
    '@/lib/scheduledMessages': { releaseScheduled: async () => { order.push(['release']); return { sent: 0 }; } },
    '@/lib/firebase': { firebase: () => ({ auth: { currentUser: { uid: 'reader' } } }) },
    './Session': { useSession: () => ({ user: { uid: 'reader' } }) },
  }, { setInterval, clearInterval });
  function Probe() { current = module.useOutbox(); return null; }
  let root;
  try {
    await act(async () => { root = create(React.createElement(module.OutboxProvider, null, React.createElement(Probe))); });
    const options = { privateText: true, viewSettings: { mode: 'view_once', viewCount: 0 } };
    await act(async () => { current.enqueue({ id: 'secret', conversationId: 'room', senderId: 'reader', text: 'only once', createdAt: new Date().toISOString(), options }); for (let i = 0; i < 70; i++) await Promise.resolve(); });
    const work = order.filter(row => row[0] !== 'release');
    assert.equal(JSON.stringify(work.map(row => row[0])), '["store","send"]');
    assert.equal(JSON.stringify(work[0].slice(1)), '["room","secret","only once"]');
    assert.equal(work[1][3], '');
    assert.equal(work[1][5], 'secret');
    assert.equal(order.filter(row => row[0] === 'release').length, 1);
  } finally { if (root) await act(async () => root.unmount()); }
});
