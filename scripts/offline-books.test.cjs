const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./test-support.cjs');
const { randomUUID } = require('node:crypto');

function fixture() {
  const files = new Map(), dirs = new Set(['/docs']);
  let uid = 'reader', calls = 0, fail = '', body = { content: '', images: ['https://cdn.test/one', 'https://cdn.test/two'] }, beforeMove = async () => {}, cleanupFails = false;
  const path = parts => parts.map(p => typeof p === 'string' ? p : p.uri).join('/').replace(/\/+ /g, '/').replace(/\/+/g, '/').replace(/\/$/, '');
  class Directory {
    constructor(...parts) { this.uri = path(parts); }
    get exists() { return dirs.has(this.uri); }
    get name() { return this.uri.split('/').pop(); }
    get parentDirectory() { return new Directory(this.uri.slice(0, this.uri.lastIndexOf('/'))); }
    create() { const parts = this.uri.split('/'); for (let i = 2; i <= parts.length; i++) dirs.add(parts.slice(0, i).join('/')); }
    list() { const prefix = this.uri + '/', direct = p => p.startsWith(prefix) && !p.slice(prefix.length).includes('/'); return [...[...dirs].filter(direct).map(p => new Directory(p)), ...[...files.keys()].filter(direct).map(p => new File(p))]; }
    delete() { if (cleanupFails && this.name.startsWith('draft-')) throw Error('temporary directory is busy'); for (const p of [...files.keys()]) if (p.startsWith(this.uri + '/')) files.delete(p); for (const p of [...dirs]) if (p === this.uri || p.startsWith(this.uri + '/')) dirs.delete(p); }
    async move(to) { const old = this.uri; await beforeMove(); if (!dirs.has(old)) throw Error('Source was deleted while the native move was pending'); for (const [p, v] of [...files]) if (p.startsWith(old + '/')) { files.set(to.uri + p.slice(old.length), v); files.delete(p); } for (const p of [...dirs]) if (p === old || p.startsWith(old + '/')) { dirs.add(to.uri + p.slice(old.length)); dirs.delete(p); } this.uri = to.uri; }
  }
  class File {
    constructor(...parts) { this.uri = path(parts); }
    get exists() { return files.has(this.uri); }
    get size() { return files.get(this.uri)?.length || 0; }
    write(value) { files.set(this.uri, value); }
    async text() { return files.get(this.uri); }
    static createDownloadTask(url, to, { signal }) { return { async downloadAsync() { calls++; signal.throwIfAborted(); if (url === fail) throw Error('network interrupted'); to.write('real image bytes'); return to; }, release() {} }; }
  }
  const Paths = { document: '/docs', availableDiskSpace: 1000000000 };
  const api = load('src/lib/offlineBooks.ts', {
    'expo-file-system': { Directory, File, Paths }, 'expo-crypto': { randomUUID },
    './firebase': { firebase: () => ({ auth: { currentUser: { uid } } }) },
    './accountPreferences': { hasPlatinum: p => p.isPlatinum },
    './policy': { safeMediaUrl: url => /^https:\/\//.test(url) ? url : null, isPublicContent: (work, adult) => work.status === 'published' && (work.ageRating !== 'R' || adult) },
    './data': { chapterContent: async () => body },
  }, { TextEncoder });
  const work = { id: 'book', title: 'A story', status: 'published', coverImage: '' }, chapters = [{ id: 'one', title: 'Opening', chapterNumber: 1 }];
  return { ...api, files, dirs, Paths, work, chapters, get calls() { return calls; }, setUid: value => uid = value, fail: value => fail = value, body: value => body = value, beforeMove: value => beforeMove = value, failCleanup: value => cleanupFails = value,
    download: (signal = new AbortController().signal, progress = () => {}, profile = { isPlatinum: true }) => api.downloadBook('reader', profile, work, chapters, ['one'], signal, progress) };
}
test('A comic commits only after every page, reopens without a network request, and can be removed', async () => {
  const f = fixture(), progress = [];
  await f.download(undefined, value => progress.push(value));
  assert.equal((await f.listDownloads('reader')).length, 1);
  const manifest = JSON.parse([...f.files].find(([path]) => path.endsWith('chapter.json'))[1]);
  assert.deepEqual(manifest.body.images, ['page-0.image', 'page-1.image']);
  const before = f.calls, saved = await f.readDownloadedChapter('reader', 'book', 'one');
  assert.equal(saved.offline, true); assert.ok(saved.body.images.every(uri => uri.startsWith('/docs/'))); assert.equal(f.calls, before);
  await f.download(); assert.equal(f.calls, before, 'completed chapters are reused');
  assert.equal(progress.at(-1).completed, 1);
  f.deleteDownload('reader', 'book', 'one'); assert.equal((await f.listDownloads('reader')).length, 0);
});
test('Interrupted or cancelled downloads never advertise partial books and clean staging files', async () => {
  const f = fixture(); f.fail('https://cdn.test/two');
  await assert.rejects(f.download(), /network/);
  assert.equal((await f.listDownloads('reader')).length, 0); assert.equal(f.files.size, 0);
  f.fail(''); const controller = new AbortController();
  await assert.rejects(f.download(controller.signal, value => { if (value.page === 1) controller.abort(); }), /abort/i);
  assert.equal((await f.listDownloads('reader')).length, 0); assert.equal(f.files.size, 0);
  await f.download(); assert.equal((await f.listDownloads('reader')).length, 1);
});
test('Downloads enforce membership, age, disk space and account isolation without fetching pages', async () => {
  const f = fixture(); await assert.rejects(f.download(undefined, undefined, { isPlatinum: false }), /Platinum/);
  f.work.ageRating = 'R'; await assert.rejects(f.download(), /unavailable/); delete f.work.ageRating;
  f.Paths.availableDiskSpace = 1; await assert.rejects(f.download(), /space/); f.Paths.availableDiskSpace = 100000000;
  assert.equal(f.calls, 0); await f.download(); f.setUid('someone-else');
  await assert.rejects(f.listDownloads('reader'), /account/); await assert.rejects(f.readDownloadedChapter('reader', 'book', 'one'), /account/);
  assert.throws(() => f.clearDownloads('reader'), /account/); assert.ok(f.files.size > 0);
});
test('Prose remains available offline, corrupted pages are repaired by a new download', async () => {
  const f = fixture(); f.body({ content: 'An offline chapter with no remote images.', images: [] });
  await f.download(); assert.equal((await f.readDownloadedChapter('reader', 'book', 'one')).body.content, 'An offline chapter with no remote images.'); assert.equal(f.calls, 0);
  f.clearDownloads('reader'); f.body({ content: '', images: ['https://cdn.test/one'] }); await f.download();
  f.files.delete([...f.files.keys()].find(path => path.endsWith('page-0.image')));
  await assert.rejects(f.readDownloadedChapter('reader', 'book', 'one'), /missing/);
  await f.download(); assert.equal((await f.readDownloadedChapter('reader', 'book', 'one')).body.images.length, 1);
});
test('Logout during an image download cannot commit a book into another account', async () => {
  const f = fixture(); await assert.rejects(f.download(undefined, value => { if (value.page === 1) f.setUid('other'); }), /account/);
  assert.equal(f.files.size, 0);
});
test('Chapter completion and cleanup wait for the asynchronous native folder move', async () => {
  let finishMove, startedMove;
  const gate = new Promise(resolve => { finishMove = resolve; }), started = new Promise(resolve => { startedMove = resolve; });
  const f = fixture(), progress = [];
  f.beforeMove(() => { startedMove(); return gate; });
  const pending = f.download(undefined, value => progress.push(value));
  await started;
  assert.equal(progress.at(-1).completed, 0);
  assert.equal((await f.listDownloads('reader')).length, 0);
  assert.ok([...f.files.keys()].some(path => path.includes('/draft-') && path.endsWith('chapter.json')));
  finishMove(); await pending;
  assert.equal(progress.at(-1).completed, 1);
  assert.equal((await f.readDownloadedChapter('reader', 'book', 'one')).body.images.length, 2);
  assert.equal([...f.dirs].some(path => path.includes('/draft-')), false);
});
test('A failed move keeps its original error even if temporary cleanup also fails, and retry recovers', async () => {
  const f = fixture(); f.beforeMove(async () => { throw Error('move ran out of storage'); }); f.failCleanup(true);
  await assert.rejects(f.download(), /move ran out of storage/);
  assert.equal((await f.listDownloads('reader')).length, 0);
  f.failCleanup(false); f.cleanInterruptedDownloads('reader');
  assert.equal(f.files.size, 0);
  f.beforeMove(async () => {}); await f.download();
  assert.equal((await f.listDownloads('reader')).length, 1);
});
test('Mobile membership follows web flags, including hourly expiry and monthly/founder accounts', () => {
  const { hasPlatinum } = load('src/lib/accountPreferences.ts', { 'firebase/firestore': {}, './firebase': {}, '@/shared/oba': load('src/shared/oba.ts') });
  const now = Date.parse('2026-10-21T12:00:00Z');
  assert.equal(hasPlatinum(null, now), false);
  assert.equal(hasPlatinum({ isPlatinum: false, platinumUntil: '2030-01-01' }, now), false);
  assert.equal(hasPlatinum({ isPlatinum: true, platinumTier: 'monthly', platinumUntil: '2026-01-01' }, now), true);
  assert.equal(hasPlatinum({ isPlatinum: true, platinumTier: 'hourly', platinumUntil: '2026-01-01' }, now), false);
  assert.equal(hasPlatinum({ isPlatinum: true, platinumTier: 'hourly', platinumUntil: '2030-01-01' }, now), true);
  assert.equal(hasPlatinum({ isPlatinum: true, platinumTier: 'hourly', platinumUntil: '2026-01-01', isFounder: true }, now), true);
});
