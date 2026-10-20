// Explicit opt-in: exercises only a disposable QA account and removes its fixtures.
const fs = require('node:fs'), crypto = require('node:crypto');
const { initializeApp, deleteApp } = require('firebase/app');
const authSDK = require('firebase/auth'), dbSDK = require('firebase/firestore');
const path = require('node:path'), ts = require('typescript');
function load(file, mocks = {}) { const module = { exports: {} }; const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText; new Function('module', 'exports', 'require', code)(module, module.exports, name => { if (Object.hasOwn(mocks, name)) return mocks[name]; if (name.endsWith('.json')) return require(path.resolve(path.dirname(file), name)); if (name.startsWith('.')) return load(path.resolve(path.dirname(file), name) + '.ts', mocks); throw Error('Unexpected dependency ' + name); }); return module.exports; }
async function main() {
  if (process.env.ILEOTAKU_LIVE_QA !== '1') throw Error('Set ILEOTAKU_LIVE_QA=1 for disposable-account QA.');
  const app = initializeApp(require('../config/firebase.public.json'), 'story-qa-' + Date.now()), auth = authSDK.getAuth(app), db = dbSDK.getFirestore(app);
  let user; const stories = [], deletions = [];
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j6OAAAAAASUVORK5CYII=', 'base64');
  const local = '/tmp/ileotaku-qa-' + crypto.randomUUID() + '.png'; fs.writeFileSync(local, png);
  const common = { 'firebase/firestore': dbSDK, './firebase': { firebase: () => ({ auth, db }) } };
  class File {
    constructor(uri) { this.path = uri.replace('file://', ''); this.exists = fs.existsSync(this.path); this.size = this.exists ? fs.statSync(this.path).size : 0; }
    createUploadTask(url, options) { return { release() {}, uploadAsync: async () => {
      const body = new FormData(); for (const [key, value] of Object.entries(options.parameters)) body.append(key, value);
      body.append(options.fieldName, new Blob([fs.readFileSync(this.path)], { type: options.mimeType }), 'fixture.png');
      const response = await fetch(url, { method: 'POST', body, signal: options.signal }), text = await response.text();
      const data = JSON.parse(text); if (data.delete_token) deletions.push(data.delete_token);
      return { status: response.status, body: text };
    } }; }
  }
  try {
    user = (await authSDK.createUserWithEmailAndPassword(auth, `mobile-qa-${Date.now()}@example.invalid`, crypto.randomBytes(24).toString('hex'))).user;
    await authSDK.updateProfile(user, { displayName: 'IleOtaku QA · temporary' });
    const { ensureProfile } = load('src/lib/auth.ts', { ...common, 'firebase/auth': authSDK, './api': {} });
    await ensureProfile(user, 2000);
    const media = load('src/lib/messageMedia.ts', { ...common, 'expo-file-system': { File, UploadType: { MULTIPART: 'multipart' } }, './api': {} });
    const service = load('src/lib/stories.ts', { ...common, './messageMedia': media });
    const signal = new AbortController().signal;
    const first = crypto.randomUUID(), second = crypto.randomUUID(); stories.push(first, second);
    await service.createNativeStory(user.uid, first, { text: 'Temporary mobile QA fixture', color: '#382650', duration: 432000000 }, signal, () => {});
    await service.createNativeStory(user.uid, first, { text: 'Temporary mobile QA fixture', color: '#382650', duration: 432000000 }, signal, () => {});
    await service.createNativeStory(user.uid, second, { text: 'Temporary upload QA fixture', color: '#382650', duration: 86400000, attachment: { uri: 'file://' + local, kind: 'image', name: 'fixture.png', mimeType: 'image/png' } }, signal, () => {});
    const rows = await dbSDK.getDocs(dbSDK.query(dbSDK.collection(db, 'stories'), dbSDK.where('uid', '==', user.uid)));
    if (rows.size !== 2) throw Error('Story retry duplicated a fixture.');
    for (const row of rows.docs) if (Date.parse(row.data().expiresAt) - Date.parse(row.data().createdAt) !== 86400000) throw Error('Free story duration did not stay at 24 hours.');
    console.log('PASS: live native text/image story protocol, idempotent retry and free expiry.');
  } finally {
    for (const id of stories) { const ref = dbSDK.doc(db, 'stories', id); if ((await dbSDK.getDoc(ref)).exists()) await dbSDK.deleteDoc(ref); }
    for (const token of deletions) {
      const response = await fetch('https://api.cloudinary.com/v1_1/otja4ste/delete_by_token', { method: 'POST', body: new URLSearchParams({ token }) });
      if (!response.ok) throw Error('A QA image could not be removed.');
    }
    if (user) { await dbSDK.deleteDoc(dbSDK.doc(db, 'users', user.uid)); await authSDK.deleteUser(user); }
    await dbSDK.terminate(db); await deleteApp(app); fs.rmSync(local, { force: true });
    console.log('Disposable QA account and Firestore story fixtures removed.');
  }
}
main().catch(error => { console.error(error.code || error.message); process.exitCode = 1; });
