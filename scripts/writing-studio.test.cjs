const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./test-support.cjs');
const plain = v => JSON.parse(JSON.stringify(v));

const store = new Map();
const AsyncStorage = { getItem: async k => store.get(k) ?? null, setItem: async (k, v) => { store.set(k, v); } };
const tools = () => load('src/lib/writingTools.ts', { '@react-native-async-storage/async-storage': { __esModule: true, default: AsyncStorage } });
const pages = () => load('src/lib/comicPages.ts');

test('Stats count words, dialogue and reading time the way readers see the text', () => {
  const t = tools();
  const s = t.textStats('## Part one\n\n“Run,” she said. **Now.**\n\n---\n\nThe city didn’t sleep. It waited.');
  assert.equal(s.words, 12);
  assert.equal(s.paragraphs, 3, 'scene breaks are not paragraphs');
  assert.equal(s.sentences, 4);
  assert.ok(s.dialogue > 0 && s.dialogue < 30);
  assert.equal(s.readingMinutes, 1);
  assert.equal(t.textStats('').words, 0);
  assert.equal(t.textStats('').readabilityLabel, '—');
});

test('Formatting wraps, unwraps and inserts at the cursor', () => {
  const t = tools();
  let r = t.applyFormat('a quiet night', { start: 2, end: 7 }, 'bold');
  assert.equal(r.text, 'a **quiet** night');
  assert.deepEqual(plain(r.selection), { start: 4, end: 9 });
  r = t.applyFormat(r.text, r.selection, 'bold');
  assert.equal(r.text, 'a quiet night', 'bold again removes it');
  assert.equal(t.applyFormat('hi', { start: 2, end: 2 }, 'italic').text, 'hi*italic*');
  assert.equal(t.applyFormat('one\ntwo', { start: 5, end: 5 }, 'heading').text, 'one\n## two');
  assert.equal(t.applyFormat('one\n## two', { start: 8, end: 8 }, 'heading').text, 'one\ntwo');
  assert.equal(t.applyFormat('End of scene.', { start: 13, end: 13 }, 'break').text, 'End of scene.\n\n---\n\n');
  assert.equal(t.applyFormat('Go', { start: 0, end: 2 }, 'dialogue').text, '“Go”');
});

test('Tidy makes typography consistent', () => {
  const t = tools();
  assert.equal(t.tidy('"Wait..." he said -- then left.  \n\n\n\nIt\'s over.'), '“Wait…” he said—then left.\n\nIt’s over.');
});

test('Find and replace is literal, case-aware and counts changes', () => {
  const t = tools();
  assert.deepEqual(plain(t.findAll('Ada and ada and ADA', 'ada')), [0, 8, 16]);
  assert.deepEqual(plain(t.findAll('Ada and ada', 'ada', true)), [8]);
  assert.deepEqual(plain(t.findAll('a.b a+b', '.')), [1]);
  const r = t.replaceAll('Ada met ada.', 'ada', 'Obi');
  assert.equal(r.text, 'Obi met Obi.');
  assert.equal(r.count, 2);
  assert.deepEqual(plain(t.outline('## One\n\ntext\n\n## Two')), [{ title: 'One', at: 0 }, { title: 'Two', at: 14 }]);
});

test('Version history skips duplicates, caps its size and keeps labelled versions', () => {
  const t = tools();
  let list = [];
  list = t.addSnapshot(list, { at: '0', title: 'A', text: 'published', words: 1, label: 'Published' });
  for (let i = 1; i <= 40; i++) list = t.addSnapshot(list, { at: String(i), title: 'A', text: `v${i}`, words: 1 });
  assert.equal(list.length, t.MAX_SNAPSHOTS);
  assert.ok(list.some(s => s.label === 'Published'), 'the published version survives');
  assert.equal(list[0].text, 'v40');
  assert.equal(t.addSnapshot(list, { at: 'x', title: 'A', text: 'v40', words: 1 }), list);
  assert.deepEqual(plain(t.changeSize('the cat sat', 'the dog sat down')), { added: 2, removed: 1 });
});

test('Goals credit only new words, and streaks count consecutive days that met the goal', async () => {
  const t = tools();
  const day = d => t.dayKey(new Date(2026, 11, d));
  let g = { daily: 500, days: { [day(5)]: 600, [day(6)]: 500, [day(7)]: 900 } };
  assert.equal(t.streak(g, new Date(2026, 11, 8)), 3, 'today not done yet still counts the run to yesterday');
  g = t.creditWords(g, 520, day(8));
  assert.equal(t.streak(g, new Date(2026, 11, 8)), 4);
  assert.equal(t.creditWords(g, -40, day(8)), g, 'deleting never counts against you');
  await t.saveGoals('u1', g);
  assert.equal((await t.readGoals('u1')).days[day(8)], 520);
  assert.equal((await t.readGoals('nobody')).daily, 500);
});

test('Story bible finds who is in this chapter', async () => {
  const t = tools();
  const entries = [{ id: '1', kind: 'character', name: 'Amara', detail: '', updatedAt: '' }, { id: '2', kind: 'place', name: 'Lagos', detail: '', updatedAt: '' }, { id: '3', kind: 'lore', name: 'x', detail: '', updatedAt: '' }];
  assert.deepEqual(plain(t.mentioned(entries, 'amara walked home.').map(e => e.id)), ['1']);
  await t.saveBible('u1', 'w1', entries);
  assert.equal((await t.readBible('u1', 'w1')).length, 3);
});

test('Comic pages sort naturally and move as a block', () => {
  const p = pages();
  assert.deepEqual(plain(p.sortByName([{ name: 'p10.png' }, { name: 'p2.png' }, { name: 'P1.png' }]).map(x => x.name)), ['P1.png', 'p2.png', 'p10.png']);
  const list = ['a', 'b', 'c', 'd', 'e'];
  assert.deepEqual(plain(p.movePages(list, [1, 3], 'up')), { pages: ['b', 'a', 'd', 'c', 'e'], selected: [0, 2] });
  assert.deepEqual(plain(p.movePages(list, [1, 3], 'down')), { pages: ['a', 'c', 'b', 'e', 'd'], selected: [2, 4] });
  assert.deepEqual(plain(p.movePages(list, [3, 4], 'start')), { pages: ['d', 'e', 'a', 'b', 'c'], selected: [0, 1] });
  assert.deepEqual(plain(p.movePages(list, [0], 'end')), { pages: ['b', 'c', 'd', 'e', 'a'], selected: [4] });
  assert.equal(p.movePages(list, [0, 1], 'up').pages, list, 'already at the top');
});

test('Comic checks flag soft pages, long strips, mixed widths and pending uploads', () => {
  const p = pages();
  const checks = p.comicChecks([{ name: 'a', width: 600, height: 900 }, { name: 'b', width: 1200, height: 30000, url: 'https://x' }]);
  const text = checks.map(c => c.text).join(' | ');
  assert.match(text, /Page 1 is under 720px/);
  assert.match(text, /Page 2 is a very long strip/);
  assert.match(text, /different widths/);
  assert.match(text, /1 page will upload/);
  assert.deepEqual(plain(p.comicChecks([])), []);
});

test('Animation episode checks block unusable files and project stats find gaps', () => {
  const a = load('src/lib/animationChecks.ts');
  const ok = a.episodeChecks({ duration: 1400, width: 1920, height: 1080, bytes: 2e8 });
  assert.ok(ok.every(c => c.level === 'ok'));
  assert.equal(a.blocking({ duration: 1400, width: 480, height: 270 }), true, 'under 360p');
  assert.equal(a.blocking({ duration: 9000, width: 1920, height: 1080 }), true, 'over two hours');
  assert.equal(a.blocking({ duration: 600, width: 1080, height: 1920 }), false, 'vertical is only a tip');
  assert.equal(a.blocking(null), false);
  const s = a.projectStats([{ status: 'approved', durationSeconds: 600, episodeNumber: 1 }, { status: 'pending', durationSeconds: 1200, episodeNumber: 4 }, { status: 'rejected', durationSeconds: 60, episodeNumber: 2 }, { status: 'removed', durationSeconds: 999, episodeNumber: 3 }]);
  assert.deepEqual(plain(s), { live: 1, waiting: 1, changes: 1, runtime: 1860, gaps: [3], next: 5 });
  assert.equal(a.runtimeLabel(1860), '31 min');
  assert.equal(a.runtimeLabel(5400), '1 h 30 min');
});
