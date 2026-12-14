const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { act, create } = require('react-test-renderer');
const { load } = require('./test-support.cjs');
const studio = load('src/lib/studio.ts');
const plain = value => JSON.parse(JSON.stringify(value));
const uploaded = { url: 'https://res.cloudinary.com/otja4ste/video/upload/v123/feed/videos/alice/edit.mov', publicId: 'feed/videos/alice/edit', duration: 12, width: 1920, height: 1080, bytes: 5000 };
const draft = (id = 'aDraft1234567890') => ({ id, caption: '  A new world #Story #Story  ', source: { uri: `file:///documents/clip-drafts/alice/${id}/source.mp4`, name: 'source.mp4', size: 5000, mimeType: 'video/mp4', upload: uploaded }, edits: { start: 2, end: 5, cover: 3, muted: true, aspect: '9:16' }, editingApp: 'capcut', updatedAt: '2026-10-17T10:00:00.000Z' });
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

test('Clip imports require readable exported videos and enforce the real 100 MB limit', () => {
  assert.equal(studio.validateClip('an-edit.MOV', 'video/quicktime', 5000), 'video/quicktime');
  assert.equal(studio.validateClip('edit.mp4', 'application/octet-stream', studio.MAX_CLIP_BYTES), 'video/mp4');
  for (const [name, mime, size] of [['project.aep', undefined, 10], ['project.xml', undefined, 10], ['file.mp4', 'text/html', 10], ['empty.mp4', undefined, 0], ['huge.mp4', undefined, studio.MAX_CLIP_BYTES + 1], ['missing.mp4', undefined, NaN]]) assert.throws(() => studio.validateClip(name, mime, size));
});
test('Trim and cover boundaries remain playable even with corrupt or out-of-range draft values', () => {
  assert.deepEqual(plain(studio.normalizeEdits({ start: -4, end: 50, cover: 80, aspect: '4:3', muted: 'yes' }, 10)), { start: 0, end: 10, cover: 9.999, muted: false, aspect: 'original' });
  const inverted = studio.normalizeEdits({ start: 99, end: -3, cover: -1 }, 10);
  assert.equal(inverted.start, 9.75); assert.equal(inverted.end, 10); assert.equal(inverted.cover, 9.75);
  assert.equal(studio.normalizeEdits({ start: NaN, end: 0 }, 12).end, 12);
  assert.throws(() => studio.normalizeEdits({}, 0.2));
});
test('Published and exported delivery URLs carry real trim, centred crop, cover and audio transforms', () => {
  const cut = studio.clipDelivery(uploaded, draft().edits, 'otja4ste');
  assert.equal(cut.duration, 3);
  assert.equal(cut.videoUrl, 'https://res.cloudinary.com/otja4ste/video/upload/so_2,eo_5/c_crop,ar_9:16,g_center/c_limit,w_1080,h_1920/ac_none/q_auto:good,f_mp4/v123/feed/videos/alice/edit.mp4');
  assert.match(cut.posterUrl, /so_3\/c_crop,ar_9:16,g_center/); assert.match(cut.posterUrl, /edit.jpg$/);
  const original = studio.clipDelivery(uploaded, { ...draft().edits, muted: false, aspect: 'original' }, 'otja4ste');
  assert.ok(!original.videoUrl.includes('ac_none')); assert.ok(!original.videoUrl.includes('c_crop')); assert.match(original.videoUrl, /w_1920,h_1080/);
  for (const url of ['https://evil.example/video/upload/v123/a.mp4', 'http://res.cloudinary.com/otja4ste/video/upload/v123/a.mp4', 'https://res.cloudinary.com/another/video/upload/v123/a.mp4', uploaded.url + '?redirect=evil', 'https://res.cloudinary.com/otja4ste/video/upload/c_crop/a.mp4']) assert.throws(() => studio.clipDelivery({ ...uploaded, url }, draft().edits, 'otja4ste'));
});

function draftStore() {
  const values = new Map(), files = new Map([['file:///cache/import.mp4', 5000]]), deleted = [];
  const uri = args => args.map(value => typeof value === 'string' ? value : value.uri).map((value, index) => index ? value.replace(/^\/+|\/+$/g, '') : value.replace(/\/+$/g, '')).join('/');
  class Directory {
    constructor(...args) { this.uri = uri(args); }
    get exists() { return [...files.keys()].some(key => key.startsWith(this.uri + '/')); }
    create() {}
    delete() { deleted.push(this.uri); for (const key of files.keys()) if (key.startsWith(this.uri + '/')) files.delete(key); }
  }
  class File {
    constructor(...args) { this.uri = uri(args); }
    get size() { return files.get(this.uri) ?? 0; }
    get exists() { return files.has(this.uri); }
    async copy(target) { files.set(target.uri, this.size); }
    delete() { deleted.push(this.uri); files.delete(this.uri); }
  }
  const mocks = { '@react-native-async-storage/async-storage': { getItem: async key => values.get(key) ?? null, setItem: async (key, value) => { await Promise.resolve(); values.set(key, value); } }, 'expo-file-system': { File, Directory, Paths: { document: 'file:///documents', cache: 'file:///cache' } }, './studio': studio };
  return { store: load('src/lib/clipDrafts.ts', mocks), files, deleted, values, mocks };
}
test('Device drafts copy out of picker caches, serialize concurrent saves, and isolate both accounts and files', async () => {
  const { store, files, deleted } = draftStore();
  const source = await store.importClip('alice', draft().id, { uri: 'file:///cache/import.mp4', name: 'export.mp4' });
  assert.ok(source.uri.startsWith(`file:///documents/clip-drafts/alice/${draft().id}/`));
  files.delete('file:///cache/import.mp4'); assert.equal(store.sourceExists(source), true);
  const a = { ...draft(), source }, b = { ...draft('anotherDraft123456'), source: null };
  await Promise.all([store.saveDraft('alice', a), store.saveDraft('alice', b)]);
  assert.equal((await store.readDrafts('alice')).length, 2); assert.equal((await store.readDrafts('bob')).length, 0);
  await assert.rejects(store.saveDraft('bob', a)); assert.throws(() => store.removeSource('bob', a.id, source.uri));
  await assert.rejects(store.deleteDraft('alice', '../outside'));
  await store.deleteDraft('alice', a.id); assert.equal((await store.readDrafts('alice')).length, 1);
  assert.equal(store.sourceExists(source), false); assert.ok(deleted.every(uri => uri.startsWith(`file:///documents/clip-drafts/alice/${a.id}`)));
});
test('Draft storage refuses an eleventh draft while allowing existing edits to be saved', async () => {
  const { store } = draftStore();
  for (let i = 0; i < 10; i++) await store.saveDraft('alice', { ...draft(`savedDraft000${i}`), source: null });
  await assert.rejects(store.saveDraft('alice', { ...draft('tooManyDrafts123'), source: null }), /10 drafts/);
  await store.saveDraft('alice', { ...draft('savedDraft0000'), source: null, caption: 'Changed' });
  assert.equal((await store.readDrafts('alice')).find(row => row.id === 'savedDraft0000').caption, 'Changed');
});
test('Draft autosave flushes the latest edit on background and unmount; publishing cleanup cannot resurrect it', async () => {
  const writes = [], removes = [], listeners = new Set(); let current, root;
  const { useClipDraft } = load('src/hooks/useClipDraft.ts', { react: React, 'react-native': { AppState: { addEventListener: (_, callback) => { listeners.add(callback); return { remove: () => listeners.delete(callback) }; } } }, '@/lib/clipDrafts': { saveDraft: async (uid, value) => { writes.push({ uid, value }); }, deleteDraft: async (...args) => removes.push(args) }, '@/lib/policy': load('src/lib/policy.ts') });
  function Editor({ uid }) { current = useClipDraft(uid, { ...draft(), source: null }); return null; }
  await act(async () => { root = create(React.createElement(Editor, { uid: 'alice', key: 'alice' })); });
  await act(async () => { current.change(value => ({ ...value, caption: 'Latest edit' })); });
  await act(async () => { listeners.forEach(callback => callback('background')); });
  assert.equal(writes.at(-1).value.caption, 'Latest edit');
  await act(async () => { root.update(React.createElement(Editor, { uid: 'bob', key: 'bob' })); });
  assert.ok(writes.every(write => write.uid === 'alice')); assert.notEqual(current.draft.caption, 'Latest edit');
  await act(async () => { current.change(value => ({ ...value, caption: 'Bob edit' })); await current.flush(); await current.remove(); });
  const count = writes.length; await act(async () => root.unmount());
  assert.equal(writes.length, count); assert.equal(removes[0][0], 'bob');
});

function publisher(profile = {}, currentUid = 'alice') {
  const rows = new Map(), writes = [];
  const person = { uid: 'alice', displayName: 'Alice', isVerified: true, verifiedType: 'creator', foundingCreator: true, ...profile };
  const snapshot = data => ({ exists: () => !!data, data: () => data });
  const ref = (_, ...parts) => parts.join('/');
  const api = load('src/lib/publishClip.ts', { 'firebase/firestore': { doc: ref, collection: ref, query: value => value, where: () => null, orderBy: () => null, limit: () => null, getDocs: async () => ({ docs: [] }), runTransaction: async (_, action) => action({ get: async key => snapshot(key === 'users/alice' ? person : rows.get(key)), set: (key, value) => { rows.set(key, value); writes.push(value); } }) }, './firebase': { firebase: () => ({ db: {}, auth: { currentUser: currentUid ? { uid: currentUid } : null } }) }, './studio': studio, './clipMedia': { cloudName: 'otja4ste' }, '@/shared/forYouScore': load('src/shared/forYouScore.ts'), '@/shared/feedAlgorithm': load('src/shared/feedAlgorithm.ts') });
  return { ...api, rows, writes, person };
}
test('Publishing writes edited shared-feed fields with fresh profile badges and is idempotent after a lost response', async () => {
  const api = publisher();
  const id = await api.publishClip('alice', draft()); await api.publishClip('alice', draft());
  assert.equal(id, draft().id); assert.equal(api.writes.length, 1);
  const post = api.writes[0]; assert.equal(post.content, 'A new world #Story #Story'); assert.deepEqual(Array.from(post.hashtags), ['story']);
  assert.equal(post.verifiedType, 'creator'); assert.equal(post.isFoundingCreator, true); assert.equal(post.videoDuration, 3); assert.match(post.videoUrl, /ac_none/);
  assert.equal(post.boostLevel, 0); assert.equal(post.boostExpiresAt, null); assert.equal(post.isDraft, false); assert.equal(post.forYouEligible, true); assert.equal(post.forYouScore, 0, 'Firestore rules require new posts to start unranked');
  api.person.isVerified = false; api.person.verifiedType = null; api.person.foundingCreator = false;
  await api.publishClip('alice', draft('aDifferentDraft12'));
  assert.equal(api.writes[1].isVerified, false); assert.equal(api.writes[1].verifiedType, null); assert.equal(api.writes[1].isFoundingCreator, false);
});
test('Unprepared, banned, switched-account and conflicting-ID publishes never write a post', async () => {
  const api = publisher();
  await assert.rejects(api.publishClip('alice', { ...draft(), source: null }));
  await assert.rejects(api.publishClip('bob', draft()));
  await assert.rejects(api.publishClip('alice', { ...draft(), caption: 'a'.repeat(501) }));
  api.rows.set(`creatorFeed/${draft().id}`, { uid: 'other' }); await assert.rejects(api.publishClip('alice', draft()));
  const banned = publisher({ isBanned: true }); await assert.rejects(banned.publishClip('alice', draft()));
  const signedOut = publisher({}, null); await assert.rejects(signedOut.publishClip('alice', draft()));
  assert.equal(api.writes.length + banned.writes.length + signedOut.writes.length, 0);
});

test('Native uploads send a multipart file with cancellation/progress and reject untrusted or failed responses', async () => {
  const state = { body: { resource_type: 'video', secure_url: uploaded.url, public_id: uploaded.publicId, ...uploaded }, status: 200, released: 0 }; let options, destination;
  class File { get size() { return 5000; } createUploadTask(url, opts) { options = opts; destination = url; return { uploadAsync: async () => { opts.onProgress({ bytesSent: 2500, totalBytes: 5000 }); if (opts.signal.aborted) throw Error('aborted'); return { status: state.status, body: JSON.stringify(state.body) }; }, release: () => state.released++ }; } }
  const media = load('src/lib/clipMedia.ts', { 'expo-file-system': { File, UploadType: { MULTIPART: 1 } }, 'expo-sharing': {}, '../../config/media.public.json': { cloudName: 'otja4ste', uploadPreset: 'ileotaku_uploads' }, './studio': studio, './uploadGrant': { signedUpload: async (folder, resourceType, cloud) => ({ cloud, parameters: { api_key: 'k', timestamp: '1', signature: 'sig', folder } }) } }, { process: { env: {} } });
  const controller = new AbortController(), progress = [];
  const result = await media.uploadClip('alice', draft().source, controller.signal, value => progress.push(value));
  assert.equal(result.publicId, uploaded.publicId); assert.deepEqual(progress, [50]); assert.equal(options.signal, controller.signal); assert.equal(options.parameters.folder, 'feed/videos/alice'); assert.equal(options.parameters.signature, 'sig'); assert.equal(options.parameters.upload_preset, undefined); assert.match(destination, /^https:\/\/api.cloudinary.com\//);
  state.body.secure_url = 'https://evil.example/clip.mp4'; await assert.rejects(media.uploadClip('alice', draft().source, controller.signal, () => {}));
  state.status = 400; state.body = { error: { message: 'Upload refused' } }; await assert.rejects(media.uploadClip('alice', draft().source, controller.signal, () => {}), /Upload refused/);
  controller.abort(); await assert.rejects(media.uploadClip('alice', draft().source, controller.signal, () => {}), /aborted/); assert.equal(state.released, 4);
});
test('Android install summaries advertise only finished signed builds from Expo artifact hosts', async () => {
  const { buildSummary } = await import('./summarize-build.mjs');
  const build = { platform: 'ANDROID', status: 'FINISHED', artifacts: { buildUrl: 'https://expo.dev/artifacts/eas/signed.apk' } };
  assert.match(buildSummary([build], 'preview'), /Download the signed APK/); assert.match(buildSummary([build], 'production'), /AAB is for Google Play/);
  assert.match(buildSummary([build], 'release'), /Download the signed APK/);
  assert.throws(() => buildSummary([{ ...build, artifacts: { buildUrl: 'https://expo.dev/artifacts/eas/signed.aab' } }], 'release'));
  assert.throws(() => buildSummary([{ ...build, status: 'ERRORED' }], 'preview')); assert.throws(() => buildSummary([{ ...build, artifacts: { buildUrl: 'https://evil.example/download.apk' } }], 'preview'));
});

test('Interrupted native renders remove partial files and always release their task', async () => {
  const files = new Map(), state = { fail: false, released: 0 }; let destination, options;
  class Directory { constructor(...parts) { this.uri = parts.join('/'); } create() {} }
  class File {
    constructor(folder, name) { this.uri = folder.uri + '/' + name; }
    get exists() { return files.has(this.uri); } get size() { return files.get(this.uri) || 0; }
    delete() { files.delete(this.uri); }
    static createDownloadTask(url, file, opts) { destination = file; options = opts; return { downloadAsync: async () => { files.set(file.uri, 50); if (state.fail || opts.signal.aborted) throw Error('Interrupted'); opts.onProgress({ bytesWritten: 50, totalBytes: 50 }); return file; }, release: () => state.released++ }; }
  }
  const media = load('src/lib/clipMedia.ts', { 'expo-file-system': { File, Directory, Paths: { cache: 'file:///cache' } }, 'expo-sharing': {}, '../../config/media.public.json': { cloudName: 'otja4ste', uploadPreset: 'ileotaku_uploads' }, './studio': studio, './uploadGrant': { signedUpload: async (folder, resourceType, cloud) => ({ cloud, parameters: { api_key: 'k', timestamp: '1', signature: 'sig', folder } }) } }, { process: { env: {} } });
  const controller = new AbortController(), progress = [];
  const result = await media.renderClip('alice', draft().id, uploaded, draft().edits, controller.signal, value => progress.push(value));
  assert.ok(result.uri.startsWith('file:///cache/rendered-clips/alice/')); assert.equal(result.duration, 3); assert.deepEqual(progress, [100]); assert.equal(options.signal, controller.signal);
  state.fail = true; await assert.rejects(media.renderClip('alice', draft().id, uploaded, draft().edits, controller.signal, () => {}));
  assert.equal(destination.exists, false); assert.equal(state.released, 2);
});
