const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./test-support.cjs');
const { OutboxEngine, mergeOutgoing, retryableSend } = load('src/lib/outboxCore.ts');
const drain = async () => { for (let i = 0; i < 70; i++) await Promise.resolve(); };
const message = (id, conversationId = 'room') => ({ id, conversationId, senderId: 'alpha', text: id, createdAt: '2026-10-21T10:00:00Z', options: {} });
function fixture(patch = {}) {
  let disk = '[]', clock = 10000;
  const sent = [], cleaned = [], writes = [];
  const adapter = { load: async () => disk, save: async items => { disk = JSON.stringify(items); writes.push(JSON.parse(disk)); }, prepare: async item => item, upload: async () => ({ mediaUrl: 'https://example.org/photo.jpg', mediaType: 'image' }), send: async item => { sent.push(item); }, cleanup: item => cleaned.push(item.id), now: () => clock, ...patch };
  return { adapter, sent, cleaned, writes, get disk() { return disk; }, advance: () => { clock += 65000; } };
}
test('Tapping send publishes an immediate pending bubble and persists before the server runs', async () => {
  let finish;
  const f = fixture({ send: () => new Promise(resolve => { finish = resolve; }) }), engine = new OutboxEngine('alpha', f.adapter);
  await engine.start(); engine.enqueue(message('one'));
  assert.equal(engine.snapshot()[0].text, 'one'); assert.equal(engine.snapshot()[0].status, 'saving');
  await drain(); assert.equal(engine.snapshot()[0].status, 'sending'); assert.equal(JSON.parse(f.disk)[0].id, 'one');
  finish(); await drain(); assert.equal(engine.snapshot().length, 0); assert.deepEqual(f.cleaned, ['one']); engine.stop();
});
test('Offline sends survive restart, preserve order, and reuse the same ids when the network returns', async () => {
  let offline = true;
  const delivered = [];
  const f = fixture({ send: async item => { if (offline) throw Object.assign(Error('offline'), { code: 'unavailable' }); delivered.push(item.id); } });
  const first = new OutboxEngine('alpha', f.adapter); await first.start(); first.enqueue(message('one')); first.enqueue(message('two')); await drain();
  assert.equal(first.snapshot()[0].status, 'waiting'); assert.equal(first.snapshot()[1].status, 'queued');
  first.stop(); offline = false; f.advance();
  const second = new OutboxEngine('alpha', f.adapter); await second.start(); await drain();
  assert.deepEqual(delivered, ['one', 'two']); assert.equal(second.snapshot().length, 0); second.stop();
});
test('A permanent rejection remains retryable, blocks that thread in order, and lets other chats send', async () => {
  const f = fixture({ send: async item => { if (item.id === 'one') throw Error('Wait for them to reply before sending another message.'); f.sent.push(item); } });
  const engine = new OutboxEngine('alpha', f.adapter); await engine.start();
  engine.enqueue(message('one')); engine.enqueue(message('two')); engine.enqueue(message('other', 'elsewhere')); await drain();
  assert.equal(engine.snapshot()[0].status, 'failed'); assert.deepEqual(f.sent.map(item => item.id), ['other']);
  await engine.cancel('one'); await drain(); assert.deepEqual(f.sent.map(item => item.id), ['other', 'two']); engine.stop();
});
test('Prepared voice/media files and confirmed uploads are persisted and not uploaded again on retry', async () => {
  let uploads = 0, attempts = 0;
  const f = fixture({ prepare: async item => ({ ...item, attachment: { ...item.attachment, uri: 'file:///documents/voice.m4a' } }), upload: async () => { uploads++; return { mediaType: 'voice', mediaUrl: 'https://example.org/voice.m4a' }; }, send: async () => { if (++attempts === 1) throw Object.assign(Error('connection lost'), { code: 'unavailable' }); } });
  const first = new OutboxEngine('alpha', f.adapter); await first.start(); first.enqueue({ ...message('voice'), attachment: { uri: 'file:///cache/voice.m4a', name: 'voice.m4a', mimeType: 'audio/mp4', kind: 'voice' } }); await drain(); first.stop();
  assert.equal(JSON.parse(f.disk)[0].attachment.uri, 'file:///documents/voice.m4a'); assert.equal(JSON.parse(f.disk)[0].uploaded, true);
  f.advance(); const second = new OutboxEngine('alpha', f.adapter); await second.start(); await drain();
  assert.equal(uploads, 1); assert.equal(attempts, 2); assert.equal(second.snapshot().length, 0); second.stop();
});
test('Account switches stop queued sends, reject foreign messages, and never restore another account’s queue', async () => {
  let finishUpload, sends = 0;
  const f = fixture({ upload: () => new Promise(resolve => { finishUpload = resolve; }), send: async () => { sends++; } });
  const engine = new OutboxEngine('alpha', f.adapter); await engine.start();
  assert.throws(() => engine.enqueue({ ...message('foreign'), senderId: 'beta' }), /account changed/);
  engine.enqueue({ ...message('one'), attachment: { uri: 'file:///a', name: 'a', mimeType: 'image/png', kind: 'image' } }); await drain(); engine.stop();
  finishUpload({ mediaType: 'image', mediaUrl: 'https://example.org/a.png' }); await drain(); assert.equal(sends, 0);
  const beta = new OutboxEngine('beta', f.adapter); await beta.start(); await drain(); assert.equal(beta.snapshot().length, 0); assert.equal(sends, 0); beta.stop();
});
test('Disk failures retain an actionable unsent message and never contact the server', async () => {
  let full = false;
  const f = fixture({ save: async () => { if (full) throw Error('disk full'); } }), engine = new OutboxEngine('alpha', f.adapter);
  await engine.start(); full = true; engine.enqueue(message('one')); await drain();
  assert.equal(engine.snapshot()[0].status, 'failed'); assert.match(engine.snapshot()[0].error, /space/); assert.equal(f.sent.length, 0);
  full = false; engine.retry('one'); await drain(); assert.equal(f.sent.length, 1); engine.stop();
});
test('A missing recording keeps its actual preparation error instead of suggesting an upload size limit', async () => {
  const f = fixture({ prepare: async () => { throw Error('This file is missing or empty. Record a new voice note.'); } });
  const engine = new OutboxEngine('alpha', f.adapter); await engine.start(); engine.enqueue(message('missing-voice')); await drain();
  assert.equal(engine.snapshot()[0].status, 'failed');
  assert.match(engine.snapshot()[0].error, /missing or empty/);
  assert.equal(f.sent.length, 0); engine.stop();
});
test('Server acknowledgements replace optimistic rows without duplicate bubbles or false read ticks', () => {
  const outgoing = { ...message('one'), status: 'waiting', attempts: 1 };
  const server = { ...message('one'), text: 'acknowledged', seenBy: [] };
  const merged = mergeOutgoing([server], [outgoing]); assert.equal(merged.length, 1); assert.equal(merged[0].text, 'acknowledged'); assert.equal(merged[0].status, undefined);
  assert.equal(retryableSend({ status: 503 }), true); assert.equal(retryableSend({ code: 'permission-denied' }), false);
});
test('A slow media upload cannot block an unrelated text conversation, while each chat stays ordered', async () => {
  let finishUpload;
  const sent = [];
  const f = fixture({ upload: () => new Promise(resolve => { finishUpload = resolve; }), send: async item => sent.push(item.id) });
  const engine = new OutboxEngine('alpha', f.adapter); await engine.start();
  engine.enqueue({ ...message('video', 'media'), attachment: { uri: 'file:///movie', kind: 'video' } });
  engine.enqueue(message('after-video', 'media')); engine.enqueue(message('text', 'other')); await drain();
  assert.deepEqual(sent, ['text']);
  finishUpload({ mediaType: 'video', mediaUrl: 'https://example.com/movie.mp4' }); await drain();
  assert.deepEqual(sent, ['text', 'video', 'after-video']); engine.stop();
});
