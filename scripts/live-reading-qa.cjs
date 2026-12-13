// Opt-in production-backend smoke test. Uses two disposable accounts, never real users.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), assert = require('node:assert/strict');
const ts = require('typescript'), { initializeApp, deleteApp } = require('firebase/app');
const authSDK = require('firebase/auth'), dbSDK = require('firebase/firestore');
function load(file, mocks) { const module = { exports: {} }; const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText; new Function('module', 'exports', 'require', code)(module, module.exports, name => { if (Object.hasOwn(mocks, name)) return mocks[name]; if (name.startsWith('.')) return load(path.resolve(path.dirname(file), name) + '.ts', mocks); throw Error('Unexpected dependency ' + name); }); return module.exports; }
async function main() {
  if (process.env.ILEOTAKU_LIVE_QA !== '1') throw Error('Set ILEOTAKU_LIVE_QA=1 to run disposable-account QA.');
  const accounts = [], shelves = []; let active, stage = 'account creation';
  const common = { 'firebase/firestore': dbSDK, 'firebase/auth': authSDK, './api': {}, './firebase': { firebase: () => active } };
  const { ensureProfile } = load('src/lib/auth.ts', common), lists = load('src/lib/collections.ts', common), history = load('src/lib/readingHistory.ts', common);
  try {
    for (let i = 0; i < 2; i++) {
      const app = initializeApp(require('../config/firebase.public.json'), `reading-qa-${Date.now()}-${i}`), auth = authSDK.getAuth(app), db = dbSDK.getFirestore(app), record = { app, auth, db };
      accounts.push(record); active = record;
      record.user = (await authSDK.createUserWithEmailAndPassword(auth, `reading-qa-${crypto.randomUUID()}@example.invalid`, crypto.randomBytes(24).toString('hex'))).user;
      await ensureProfile(record.user, 2000);
    }
    const [a, b] = accounts; active = a;
    stage = 'create collection';
    const id = await lists.createCollection(a.user.uid, 'Temporary reading QA', 'Removed immediately after verification.', false); shelves.push(id);
    stage = 'add collection works';
    await lists.addCollectionWork(a.user.uid, id, 'qa-one'); await lists.addCollectionWork(a.user.uid, id, 'qa-two'); await lists.addCollectionWork(a.user.uid, id, 'qa-three');
    stage = 'reorder collection';
    await lists.moveCollectionWork(a.user.uid, id, 'qa-two', -1);
    assert.deepEqual((await lists.getCollection(id)).workIds, ['qa-two', 'qa-one', 'qa-three']);
    assert.equal((await lists.myCollections(a.user.uid)).length, 1);
    stage = 'private visibility';
    active = b; await assert.rejects(lists.getCollection(id));
    stage = 'publish collection';
    active = a; await lists.changeCollection(a.user.uid, id, () => ({ isPublic: true }));
    stage = 'public follow';
    active = b; assert.equal((await lists.getCollection(id)).isPublic, true);
    await lists.followCollection(b.user.uid, id, false); assert.equal(await lists.collectionFollowed(b.user.uid, id), true);
    await lists.followCollection(b.user.uid, id, true); assert.equal(await lists.collectionFollowed(b.user.uid, id), false);
    active = a;
    const now = new Date().toISOString(), h = dbSDK.doc(a.db, 'users', a.user.uid, 'history', 'reading-qa');
    stage = 'history write';
    await dbSDK.setDoc(h, { mangaId: 'qa-one', title: 'QA world', coverURL: '', chapterLabel: 'QA chapter', readAt: now, readingTimeMinutes: 1.5 });
    stage = 'reading activity';
    await dbSDK.setDoc(dbSDK.doc(a.db, 'users', a.user.uid, 'readingActivity', 'current'), { seriesId: 'qa-one', seriesTitle: 'QA world', chapterId: 'qa-chapter', chapterTitle: 'QA chapter', coverImage: '', isReading: true, startedAt: now, lastUpdatedAt: now, nativeSessionId: 'reading-qa' });
    stage = 'last-active update';
    await dbSDK.updateDoc(dbSDK.doc(a.db, 'users', a.user.uid), { lastActiveAt: now });
    stage = 'history read and erase';
    assert.equal((await history.readingHistory(a.user.uid)).length, 1);
    await history.clearReadingHistory(a.user.uid); assert.equal((await history.readingHistory(a.user.uid)).length, 0);
    active = b; await assert.rejects(history.readingHistory(a.user.uid), /account changed/);
    console.log('PASS: live collection CRUD/reorder/privacy/follow, reading history erase and activity writes.');
  } catch (error) { console.error('Failed stage:', stage); throw error; } finally {
    const errors = [];
    if (accounts[0]?.user) {
      const a = accounts[0];
      for (const id of shelves) {
        if (accounts[1]?.user) await dbSDK.deleteDoc(dbSDK.doc(accounts[1].db, 'collections', id, 'followers', accounts[1].user.uid)).catch(error => errors.push(error));
        await dbSDK.deleteDoc(dbSDK.doc(a.db, 'collections', id)).catch(error => errors.push(error));
      }
    }
    for (const a of accounts) {
      if (a.user) {
        for (const sub of ['history', 'readingActivity']) { const rows = await dbSDK.getDocs(dbSDK.collection(a.db, 'users', a.user.uid, sub)).catch(error => { errors.push(error); return null; }); if (rows) for (const row of rows.docs) await dbSDK.deleteDoc(row.ref).catch(error => errors.push(error)); }
        await dbSDK.deleteDoc(dbSDK.doc(a.db, 'users', a.user.uid)).catch(error => errors.push(error));
        await authSDK.deleteUser(a.user).catch(error => errors.push(error));
      }
      await dbSDK.terminate(a.db); await deleteApp(a.app);
    }
    if (errors.length) throw Error(`QA cleanup needs attention: ${errors.map(error => error.code || error.message).join(', ')}`);
    console.log('Both disposable Auth accounts and all Firestore fixtures removed.');
  }
}
main().then(() => process.exit(0), error => { console.error(error.code || error.message); process.exit(1); });
