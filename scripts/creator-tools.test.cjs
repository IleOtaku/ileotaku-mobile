const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./test-support.cjs');
const plain = v => JSON.parse(JSON.stringify(v));

function payouts(calls = [], fs = {}) {
  return load('src/lib/payouts.ts', {
    'firebase/firestore': { doc: (...a) => a, getDoc: async () => ({ exists: () => false }), ...fs },
    './firebase': { firebase: () => ({ db: {} }) },
    './api': { api: async (...a) => { calls.push(a); return a[0].startsWith('/api/paystack/verify-account') ? { account_name: 'ADA OBI' } : [{ name: 'Access Bank', code: '044' }, { name: 'Zenith', code: '057' }, { name: 1 }]; } },
  });
}

test('Money is shown in naira from kobo, with a proper minus sign', () => {
  const lib = payouts();
  assert.equal(lib.formatKobo(123456), '₦1,234.56');
  assert.equal(lib.formatKobo(-50000), '−₦500');
  assert.equal(lib.payoutProgress(50000, 100000), 50);
  assert.equal(lib.payoutProgress(250000, 100000), 100, 'progress caps at 100');
  assert.equal(lib.payoutProgress(-10, 100000), 0);
});

test('Bank form keeps 10 digits, finds banks by name and masks saved accounts', async () => {
  const calls = [], lib = payouts(calls);
  assert.equal(lib.cleanAccountNumber('01 23-45 6789 99'), '0123456789');
  const list = await lib.banks();
  assert.deepEqual(plain(list.map(b => b.code)), ['044', '057'], 'malformed rows are dropped');
  assert.deepEqual(plain(lib.filterBanks(list, 'zen').map(b => b.code)), ['057']);
  assert.equal(lib.maskAccount('0123456789'), '•••• 6789');
  assert.equal(await lib.verifyAccount('0123456789', '044'), 'ADA OBI');
  await lib.saveBankAccount('u1', { name: 'Access Bank', code: '044' }, '0123456789', 'ADA OBI');
  const save = calls.at(-1);
  assert.equal(save[0], '/api/paystack/create-recipient');
  assert.deepEqual(plain(save[1]), { bankCode: '044', bankName: 'Access Bank', accountNumber: '0123456789', accountName: 'ADA OBI', creatorUid: 'u1' }, 'the server, not the app, resolves and stores the account');
});

test('Earnings months run back from this one', () => {
  const lib = payouts();
  assert.deepEqual(plain(lib.recentPeriods(3, new Date('2026-01-15T00:00:00Z'))), ['2026-01', '2025-12', '2025-11']);
  assert.equal(lib.periodLabel('2026-12'), 'December 2026');
});

const insights = () => load('src/lib/insights.ts', { 'firebase/firestore': {}, './firebase': { firebase: () => ({ db: {} }) } });

test('Insights fill quiet days, merge works and compare months', () => {
  const lib = insights();
  const merged = lib.mergeDailyReads([[{ date: '2026-12-07', reads: 2 }], [{ date: '2026-12-07', reads: 3 }, { date: '2026-12-05', reads: 1 }]]);
  assert.deepEqual(plain(merged), [{ date: '2026-12-05', reads: 1 }, { date: '2026-12-07', reads: 5 }]);
  assert.deepEqual(plain(lib.fillDays(merged, 4, new Date('2026-12-08T09:00:00Z'))), [
    { date: '2026-12-05', reads: 1 }, { date: '2026-12-06', reads: 0 }, { date: '2026-12-07', reads: 5 }, { date: '2026-12-08', reads: 0 },
  ]);
  assert.equal(lib.pctChange(15, 10), 50);
  assert.equal(lib.pctChange(0, 0), null);
  assert.equal(lib.pctChange(4, 0), 100);
  assert.equal(lib.compactNumber(12500), '13K');
  assert.equal(lib.compactNumber(1500), '1.5K');
  const t = lib.postTotals([{ id: 'a', viewCount: 100, likes: ['x', 'y'], commentCount: 3, shareCount: 5 }, { id: 'b', viewCount: 300, likes: [], commentCount: 0 }]);
  assert.equal(t.views, 400); assert.equal(t.likes, 2); assert.equal(t.engagement, 2.5);
  assert.deepEqual(plain(t.best.map(p => p.id)), ['b', 'a']);
});

test('Help search matches every word, in questions or answers', () => {
  const lib = load('src/lib/help.ts');
  assert.ok(lib.FAQS.length >= 15);
  const payout = lib.searchFaqs('payouts bank');
  assert.ok(payout.length >= 1 && payout.every(f => /payout/i.test(f.q + f.a) && /bank/i.test(f.q + f.a)));
  assert.equal(lib.searchFaqs('zzzz').length, 0);
  assert.equal(lib.searchFaqs(' ').length, lib.FAQS.length);
});

test('Sticker uploads must be small PNGs', () => {
  const lib = load('src/lib/stickers.ts', { 'firebase/firestore': {}, './firebase': { firebase: () => ({ db: {} }) } });
  assert.equal(lib.stickerFileProblem({ uri: 'a.png', mimeType: 'image/png', fileSize: 2048 }), null);
  assert.match(lib.stickerFileProblem({ uri: 'a.jpg', mimeType: 'image/jpeg', fileSize: 2048 }), /PNG/);
  assert.match(lib.stickerFileProblem({ uri: 'a.png', mimeType: 'image/png', fileSize: 2 * 1024 * 1024 }), /1 MB/);
  assert.equal(lib.stickerFileProblem({ uri: 'file:///x/sticker.PNG' }), null, 'falls back to the file name');
});

test('Sticker packs are sent for review with the cover first and no price', async () => {
  const added = [];
  const lib = load('src/lib/stickers.ts', {
    'firebase/firestore': { collection: (_db, ...path) => path.join('/'), addDoc: async (path, data) => { added.push([path, data]); return { id: 'p1' }; } },
    './firebase': { firebase: () => ({ db: {} }) },
  });
  await assert.rejects(lib.submitStickerPack('u1', 'Ada', { name: 'x', description: '', stickerUrls: ['https://a'] }), /name/);
  await assert.rejects(lib.submitStickerPack('u1', 'Ada', { name: 'Cats', description: '', stickerUrls: [] }), /at least one/);
  await lib.submitStickerPack('u1', 'Ada', { name: ' Cats ', description: 'meow', stickerUrls: ['https://a.png', 'http://bad', 'https://b.png'] });
  const [path, pack] = added[0];
  assert.equal(path, 'stickerPacks');
  assert.equal(pack.name, 'Cats'); assert.equal(pack.price, 0); assert.equal(pack.status, 'pending'); assert.equal(pack.isOfficial, false);
  assert.equal(pack.coverStickerUrl, 'https://a.png'); assert.equal(pack.stickerCount, 2, 'non-https links are dropped');
  assert.deepEqual(plain(added.slice(1).map(([p, d]) => [p, d.order])), [['stickerPacks/p1/stickers', 0], ['stickerPacks/p1/stickers', 1]]);
});

test('Reading lists trim names and pick a cover that is still on the list', () => {
  const lib = load('src/lib/readingLists.ts', { 'firebase/firestore': {}, './firebase': { firebase: () => ({ db: {} }) } });
  assert.equal(lib.cleanListName('  Comfort   reads  '), 'Comfort reads');
  assert.equal(lib.cleanListName('x'.repeat(100)).length, 80);
  assert.equal(lib.coverWorkId({ workIds: ['a', 'b'], coverWorkId: 'b' }), 'b');
  assert.equal(lib.coverWorkId({ workIds: ['a', 'b'], coverWorkId: 'gone' }), 'a');
});

test('Creator pack drafts are checked the same way the server checks them', () => {
  const lib = load('src/shared/packs.ts');
  const good = { name: 'Midnight Bloom', tagline: '', items: { name: { label: 'Violet Flow', style: 'flow', colors: ['#9b6bff', '#4da3ff'] }, aura: { label: 'Night Petals', ring: ['#9b6bff', '#3fe0b0'], particles: ['sparkle', 'blossom'], motion: 'orbit' }, entrance: { label: 'Bloom Burst', style: 'burst', emojis: ['sparkle', 'star'], banner: '' } } };
  assert.equal(lib.validCreatorPackDraft(good).ok, true);
  assert.equal(lib.validCreatorPackDraft({ ...good, items: { ...good.items, entrance: { ...good.items.entrance, style: 'sleigh' } } }).ok, false, 'official-only styles are refused');
  assert.equal(lib.validCreatorPackDraft({ ...good, name: 'ab' }).ok, false);
  assert.equal(lib.validCreatorPackDraft({ ...good, items: { ...good.items, aura: { ...good.items.aura, particles: ['✨'] } } }).ok, false, 'emoji are refused: packs use our own shapes');
  assert.equal(lib.validCreatorPackDraft({ ...good, items: { ...good.items, entrance: { ...good.items.entrance, emojis: ['dragon'] } } }).ok, false, 'official-only shapes are refused');
});

test('Flair art: every shape is drawable and old emoji map to a drawing', () => {
  const art = load('src/shared/fxArt.ts');
  for (const [id, sprite] of Object.entries(art.FX_SPRITES)) {
    assert.equal(sprite.id, id);
    assert.ok(sprite.layers.length > 0, id);
    for (const layer of sprite.layers) assert.match(layer.d, /^M[-\d.]/, `${id} path starts with a move`);
  }
  assert.equal(art.fxSpriteFor('🌸').id, 'petal');
  assert.equal(art.fxSpriteFor('❄️').id, 'snowflake');
  assert.equal(art.fxSpriteFor('nonsense').id, 'spark');
  for (const id of art.CREATOR_FX_SPRITES) assert.ok(art.FX_SPRITES[id], id);
});

test('Website links for the new screens open inside the app', () => {
  const { appDestination } = load('src/lib/appLinks.ts');
  assert.equal(appDestination('https://ileotaku.com/collection/abc'), '/reading-list/abc');
  assert.equal(appDestination('https://www.ileotaku.com/feed/tag/manga'), '/tag/manga');
  assert.equal(appDestination('https://ileotaku.com/feed/search'), '/feed-search');
  assert.equal(appDestination('https://ileotaku.com/sound/s1'), '/sound/s1');
  assert.equal(appDestination('https://ileotaku.com/packs/create'), '/pack-create');
  assert.equal(appDestination('https://ileotaku.com/stickers/my'), '/my-stickers');
  assert.equal(appDestination('https://ileotaku.com/help'), '/help');
  assert.equal(appDestination('https://ileotaku.com/profile/u9'), '/creator/u9');
  assert.equal(appDestination('https://ileotaku.com/profile'), '/(tabs)/profile');
  assert.equal(appDestination('https://ileotaku.com/feed/p1'), '/moment/p1');
  assert.equal(appDestination('https://evil.example/collection/abc'), null);
});

test('Flair art draws as SVG with gradients and clips scoped to each sprite', () => {
  const React = require('react');
  const { act, create } = require('react-test-renderer');
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const svg = new Proxy({ __esModule: true, default: 'Svg' }, { get: (t, k) => (k in t ? t[k] : String(k)) });
  const { FxSprite } = load('src/components/flair/FxSprite.tsx', {
    react: React, 'react/jsx-runtime': require('react/jsx-runtime'), 'react-native-svg': svg, '@/shared/fxArt': load('src/shared/fxArt.ts'),
  });
  let tree;
  act(() => { tree = create(React.createElement(FxSprite, { token: '👑', size: 40, accent: '#ff0000' })); });
  const paths = tree.root.findAll(n => n.type === 'Path');
  const gradients = tree.root.findAll(n => n.type === 'LinearGradient' || n.type === 'RadialGradient').map(n => n.props.id);
  assert.ok(paths.length > 2, 'the crown is drawn from several layers');
  assert.ok(gradients.length > 0, 'the crown has gold foil');
  const clips = tree.root.findAll(n => n.type === 'ClipPath').map(n => n.props.id);
  const target = paint => /^url\(#(.+)\)$/.exec(paint ?? '')?.[1];
  for (const p of paths) {
    for (const paint of [p.props.fill, p.props.stroke]) if (target(paint)) assert.ok(gradients.includes(target(paint)), `${paint} points at a gradient in this sprite`);
    if (p.props.clipPath) assert.ok(clips.includes(target(p.props.clipPath)), `${p.props.clipPath} points at a clip in this sprite`);
  }
  act(() => tree.unmount());
});
