const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./test-support.cjs');

const lib = load('src/lib/appUpdate.ts', {
  './config': { API_ORIGIN: 'https://www.ileotaku.com' },
  './policy': load('src/lib/policy.ts'),
});
const info = (latest, minimumVersionCode = 1) => lib.parseVersionInfo({ android: { latest, minimumVersionCode } });
const plain = v => JSON.parse(JSON.stringify(v));

test('A newer build on ileotaku.com shows a banner until that release is dismissed', () => {
  const v19 = info({ version: '0.14.0', versionCode: 19 });
  assert.deepEqual(plain(lib.updateState(18, v19, null)), { kind: 'available', version: '0.14.0', versionCode: 19 });
  assert.equal(lib.updateState(18, v19, 19).kind, 'none', 'dismissed for this release');
  assert.equal(lib.updateState(18, info({ version: '0.15.0', versionCode: 20 }), 19).kind, 'available', 'a later release asks again');
  assert.equal(lib.updateState(19, v19, null).kind, 'none', 'already up to date');
  assert.equal(lib.updateState(20, v19, null).kind, 'none', 'a build newer than the site is never told to go back');
});

test('Builds the server no longer supports must update, and cannot dismiss it', () => {
  const state = lib.updateState(12, info({ version: '0.14.0', versionCode: 19 }, 15), 19);
  assert.equal(state.kind, 'required');
});

test('Development builds, missing releases and malformed answers never prompt', () => {
  assert.equal(lib.installedVersionCode(null), null);
  assert.equal(lib.installedVersionCode('abc'), null);
  assert.equal(lib.installedVersionCode('18'), 18);
  assert.equal(lib.updateState(null, info({ version: '0.14.0', versionCode: 19 }), null).kind, 'none');
  assert.equal(lib.updateState(18, info(null, 30), null).kind, 'none', 'nothing to download, so nothing to demand');
  for (const bad of [null, {}, { android: null }, { android: { latest: null } }, { android: { latest: { version: '1', versionCode: 19 }, minimumVersionCode: 1 } }, { android: { latest: { version: '0.14.0', versionCode: -1 }, minimumVersionCode: 1 } }]) {
    assert.equal(lib.updateState(18, lib.parseVersionInfo(bad), null).kind, 'none', JSON.stringify(bad));
  }
});

test('Update always opens the website download, whatever the server says', () => {
  assert.equal(lib.downloadUrl(), 'https://www.ileotaku.com/api/app/download');
});
