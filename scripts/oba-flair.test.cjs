const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./test-support.cjs');

const oba = load('src/shared/oba.ts');
const packs = load('src/shared/packs.ts', { './oba': oba });
const gifts = load('src/shared/gifts.ts');
const seasons = load('src/shared/seasons.ts', { './packs': packs });
const future = '2999-01-01T00:00:00.000Z', past = '2000-01-01T00:00:00.000Z';

test('Oba counts as Platinum everywhere, and nobody is shown as both', () => {
  const prefs = load('src/lib/accountPreferences.ts', { 'firebase/firestore': {}, './firebase': {}, '@/shared/oba': oba });
  assert.equal(prefs.hasPlatinum({ obaUntil: future, isPlatinum: false }), true, 'an active Oba unlocks Platinum perks even with the Platinum flag off');
  assert.equal(prefs.membership({ obaUntil: future, isPlatinum: true, platinumUntil: future }), 'oba');
  assert.equal(prefs.membership({ isPlatinum: true, platinumUntil: future }), 'platinum');
  assert.equal(prefs.membership({ obaUntil: past, isPlatinum: false }), null, 'a lapsed Oba is nothing');
  assert.equal(prefs.hasPlatinum({ isPlatinum: true, platinumTier: 'hourly', platinumUntil: past }), false, 'only hourly Platinum ends on its own, as on the web');
  assert.equal(prefs.hasPlatinum({ obaUntil: oba.OBA_PERMANENT_UNTIL }), true, 'the founder’s permanent Oba');
});

test('Flair resolves Oba effects only while paid, and pack items for good', () => {
  assert.equal(packs.resolveFlair(null), null);
  const active = packs.resolveFlair({ uid: 'a', until: future, name: 'fire', aura: 'embers', entrance: 'dragon', accent: '#ff4d4d' });
  assert.equal(active.oba, true);
  assert.equal(active.nameOn && active.auraOn && active.entranceOn, true);
  assert.equal(packs.resolveFlair({ uid: 'a', until: past, name: 'fire' }), null, 'lapsed Oba with no pack shows nothing');
  const xmas = packs.OFFICIAL_PACKS.find(p => p.id === 'christmas-2026');
  const packed = packs.resolveFlair({ uid: 'b', until: past, packName: packs.packItem(xmas, 'name') });
  assert.equal(packed.oba, false, 'no crown without Oba');
  assert.equal(packed.nameOn, true);
  assert.equal(packed.auraOn, false);
});

test('The Christmas 2026 pack and season close at midnight on 6 January 2027, Lagos time', () => {
  const xmas = packs.OFFICIAL_PACKS.find(p => p.id === 'christmas-2026');
  const before = Date.parse('2027-01-05T22:59:00Z'), after = Date.parse('2027-01-05T23:00:00Z');
  assert.equal(packs.packOnSale(xmas, before), true);
  assert.equal(packs.packOnSale(xmas, after), false);
  assert.equal(packs.packVaulted(xmas, after), true, 'owners keep it after it leaves the store');
  assert.equal(seasons.activeSeason(before)?.id, 'christmas-2026');
  assert.equal(seasons.activeSeason(after), null);
  assert.equal(seasons.seasonDaysLeft(seasons.SEASONS[0], Date.parse('2026-12-08T12:00:00Z')), 29);
  assert.equal(packs.packPrice({ official: false, priceCoins: 10 }), packs.CREATOR_PACK_PRICE_COINS, 'creator packs never sell below the standard price');
});

test('Gift catalogue: combos only for small gifts, full-screen for big ones, levels climb', () => {
  const kola = gifts.giftById('kola'), throne = gifts.giftById('throne');
  assert.equal(gifts.maxQuantity(kola), gifts.MAX_COMBO);
  assert.equal(gifts.maxQuantity(throne), 1);
  assert.equal(gifts.giftIsFullScreen(kola, 1), false);
  assert.equal(gifts.giftIsFullScreen(throne, 1), true);
  assert.equal(gifts.giftIsFullScreen(kola, 20), true, 'a big combo takes the screen too');
  assert.equal(gifts.gifterLevel(0).level, 0);
  assert.equal(gifts.gifterLevel(2_500).title, 'Fan');
  assert.equal(gifts.gifterLevel(5_000_000).next, null);
  assert.equal(gifts.giftLabel(kola, 3), 'Kola Nut ×3');
});

class ApiError extends Error { constructor(status, message) { super(message); this.status = status; } }
function giftClient(apiImpl) {
  const calls = [];
  const lib = load('src/lib/gifts.ts', {
    'firebase/firestore': {}, 'expo-crypto': { randomUUID: () => 'b6d1c8e2-1111-4c2a-9d3e-aaaaaaaaaaaa' },
    './firebase': { firebase: () => ({ auth: { currentUser: { uid: 'me' } }, db: {} }) },
    './api': { ApiError, api: async (path, body) => { calls.push({ path, body }); return apiImpl(calls.length); } },
  });
  return { lib, calls };
}

test('Sending a gift retries a dropped connection with the same clientId, so it can never charge twice', async () => {
  const { lib, calls } = giftClient(n => { if (n === 1) throw new TypeError('Network request failed'); return { success: true, gifterLevel: 2 }; });
  const result = await lib.sendGift({ toUid: 'creator', giftId: 'kola', quantity: 1, context: { type: 'profile' } });
  assert.equal(result.ok, true);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].body.clientId, calls[1].body.clientId);
  assert.match(calls[0].body.clientId, /^[A-Za-z0-9_-]{8,64}$/);
  assert.equal(calls[0].path, '/api/gifts/send');
});

test('A refused gift is not retried, and running out of coins is reported as such', async () => {
  const { lib, calls } = giftClient(() => { throw new ApiError(402, 'Not enough coins for this gift.'); });
  const result = await lib.sendGift({ toUid: 'creator', giftId: 'throne', quantity: 1, context: { type: 'profile' } });
  assert.equal(result.ok, false);
  assert.equal(result.insufficient, true);
  assert.equal(calls.length, 1);
});

test('Gift buttons show only for creators who can earn', () => {
  const { lib } = giftClient(() => ({}));
  assert.equal(lib.canReceiveGifts({ isCreator: true, monetized: true }), true);
  assert.equal(lib.canReceiveGifts({ isCreator: true, monetized: false }), false);
  assert.equal(lib.canReceiveGifts({ isCreator: true, monetized: true, isBanned: true }), false);
  assert.equal(lib.canReceiveGifts({ monetized: true }), false, 'readers can’t be gifted');
  assert.equal(lib.canReceiveGifts({ isFounder: true }), true);
  assert.equal(lib.canReceiveGifts(null), false);
});

test('Reposting goes through the server (which keeps the count), and reads the public marker', async () => {
  const calls = [], reads = [];
  const lib = load('src/lib/reposts.ts', {
    'firebase/firestore': { doc: (_db, ...path) => path.join('/'), getDoc: async ref => { reads.push(ref); return { exists: () => ref.endsWith('/me') }; } },
    './firebase': { firebase: () => ({ db: {} }) },
    './api': { api: async (path, body) => { calls.push({ path, body }); return { success: true, reposted: body.repost, changed: true }; } },
  });
  assert.equal(await lib.hasReposted('post1', 'me'), true);
  assert.equal(reads[0], 'creatorFeed/post1/reposts/me');
  await lib.setRepost('post1', false);
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0])), { path: '/api/feed/repost', body: { postId: 'post1', repost: false } });
});
