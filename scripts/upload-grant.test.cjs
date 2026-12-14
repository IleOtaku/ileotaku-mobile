const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./test-support.cjs');

class ApiError extends Error { constructor(status, message) { super(message); this.status = status; } }
function signer(reply) {
  const calls = [];
  const mod = load('src/lib/uploadGrant.ts', { '../../config/media.public.json': { cloudName: 'otja4ste', uploadPreset: 'ileotaku_uploads' }, './api': { ApiError, api: async (...args) => { calls.push(args); return reply(...args); } } }, { process: { env: {} } });
  return { ...mod, calls };
}
const good = (path, body) => ({ cloud: 'otja4ste', apiKey: 'k1', timestamp: '1700000000', signature: 'abc', folder: body.folder, uploadPreset: 'ileotaku_uploads', allowedFormats: 'jpg,png' });

test('Uploads are signed by the website for the exact folder and nothing unsigned is sent', async () => {
  const s = signer(good);
  const { cloud, parameters } = await s.signedUpload('avatars/me', 'image', 'otja4ste');
  assert.equal(cloud, 'otja4ste');
  assert.equal(JSON.stringify(s.calls[0].slice(0, 3)), JSON.stringify(['/api/cloudinary/sign', { folder: 'avatars/me', resourceType: 'image' }, true]));
  assert.equal(JSON.stringify(parameters), JSON.stringify({ api_key: 'k1', timestamp: '1700000000', signature: 'abc', folder: 'avatars/me', upload_preset: 'ileotaku_uploads', allowed_formats: 'jpg,png' }));
});

test('A grant for another folder, cloud or without a signature is refused', async () => {
  await assert.rejects(signer((p, b) => ({ ...good(p, b), folder: 'avatars/someone' })).signedUpload('avatars/me', 'image', 'otja4ste'), /permission was denied/);
  await assert.rejects(signer((p, b) => ({ ...good(p, b), cloud: 'other' })).signedUpload('avatars/me', 'image', 'otja4ste'), /permission was denied/);
  await assert.rejects(signer((p, b) => ({ ...good(p, b), signature: '' })).signedUpload('avatars/me', 'image', 'otja4ste'), /permission was denied/);
  await assert.rejects(signer(() => { throw Error('Sign in to continue.'); }).signedUpload('avatars/me', 'image', 'otja4ste'), /Sign in/);
});

test('Only a website that is not configured to sign (503) falls back to the old preset', async () => {
  const fallback = await signer(() => { throw new ApiError(503, 'not configured'); }).signedUpload('avatars/me', 'image', 'otja4ste');
  assert.equal(JSON.stringify(fallback), JSON.stringify({ cloud: 'otja4ste', parameters: { upload_preset: 'ileotaku_uploads', folder: 'avatars/me' } }));
  await assert.rejects(signer(() => { throw new ApiError(403, 'not yours'); }).signedUpload('avatars/someone', 'image', 'otja4ste'), /not yours/);
  await assert.rejects(signer(() => { throw new ApiError(401, 'Sign in to continue.'); }).signedUpload('avatars/me', 'image', 'otja4ste'), /Sign in/);
});

test('No upload path in the app sends the unsigned preset any more', () => {
  const fs = require('node:fs');
  for (const f of ['src/lib/clipMedia.ts', 'src/lib/animationMedia.ts', 'src/lib/messageMedia.ts']) {
    const src = fs.readFileSync(f, 'utf8');
    assert.doesNotMatch(src, /upload_preset/, f);
    assert.match(src, /signedUpload\(/, f);
  }
});
