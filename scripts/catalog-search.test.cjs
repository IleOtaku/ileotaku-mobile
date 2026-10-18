const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./test-support.cjs');
const policy = load('src/lib/policy.ts');
const { searchCatalog } = load('src/lib/catalogSearch.ts');
const options = { search: '', genre: 'All', filter: 'All worlds', sort: 'new' };
const work = (id, extra = {}) => ({ id: String(id).padStart(4, '0'), title: `World ${id}`, authorName: 'Reader', genres: ['Fantasy'], format: 'prose', source: 'public_domain', publishedAt: '2026-01-01', ...extra });

function catalogHarness(rows, onRead = () => {}) {
  let reads = 0;
  const data = load('src/lib/data.ts', {
    'firebase/firestore': { collection: () => ({}), documentId: () => '__name__', orderBy: value => ({ order: value }), limit: value => ({ limit: value }), startAfter: value => ({ after: value.id }), query: (...clauses) => Object.assign({}, ...clauses), getDocsFromServer: async query => {
      reads++; await onRead();
      const docs = rows.filter(row => !query.after || row.id > query.after).slice(0, query.limit).map(row => ({ id: row.id, data: () => row }));
      return { docs, size: docs.length };
    } },
    './firebase': { firebase: () => ({ db: {} }) }, './api': {}, './policy': policy, './social': {}, '@/shared/feedAlgorithm': {}, '@/shared/forYouScore': {},
  });
  return { ...data, reads: () => reads };
}

test('Full-catalogue search finds older titles beyond the first 40 and beyond 300, including metadata without a published date', async () => {
  const rows = Array.from({ length: 323 }, (_, i) => work(i));
  rows[322] = work(322, { title: 'The Hidden Garden', publishedAt: undefined });
  const h = catalogHarness(rows), all = await h.fullCatalog();
  assert.equal(all.length, 323); assert.equal(h.reads(), 4);
  assert.equal(new Set(all.map(row => row.id)).size, 323);
  assert.deepEqual(Array.from(searchCatalog(all, { ...options, search: 'hidden garden' }), row => row.id), ['0322']);
});
test('Search handles accents, punctuation, mixed fields and title relevance; sorting and filters use every title', () => {
  const rows = [work(1, { title: 'Other', description: 'The story of Ile Otaku', totalReads: 1 }), work(2, { title: 'Ílé—Otaku', authorName: 'Ada Lovelace', genres: ['Sci-Fi'], source: 'creator', totalReads: 300 }), work(3, { title: 'Ílé Otaku Adventures', format: 'manga', totalReads: 2 })];
  assert.deepEqual(Array.from(searchCatalog(rows, { ...options, search: 'ILE OTAKU' }), row => row.id), ['0002', '0003', '0001']);
  assert.equal(searchCatalog(rows, { ...options, search: 'ada sci fi' })[0].id, '0002');
  assert.equal(searchCatalog(rows, { ...options, search: 'not present' }).length, 0);
  assert.equal(searchCatalog(rows, { ...options, sort: 'popular' })[0].id, '0002');
  assert.equal(searchCatalog(rows, { ...options, filter: 'Comics' })[0].id, '0003');
  assert.equal(searchCatalog(rows, { ...options, filter: 'Originals', genre: 'Sci-Fi' })[0].id, '0002');
  assert.equal(rows[0].id, '0001'); // Sorting must not mutate the stored index.
});
test('Full metadata scans preserve visibility and age policy, even when an entire page is ineligible', async () => {
  const hidden = Array.from({ length: 100 }, (_, i) => work(i, { isHidden: true }));
  const h = catalogHarness([...hidden, work(100), work(101, { ageRating: 'R' }), work(102, { visibility: 'private' }), work(103, { isDeleted: true }), work(104, { isDraft: true })]);
  assert.deepEqual(Array.from(await h.fullCatalog(), row => row.id), ['0100']);
  assert.deepEqual(Array.from(await h.fullCatalog(true), row => row.id), ['0100', '0101']);
});
test('Cancelled catalogue scans cannot publish partial results or keep reading more pages', async () => {
  const signal = new AbortController(), h = catalogHarness(Array.from({ length: 150 }, (_, i) => work(i)), () => signal.abort());
  await assert.rejects(h.fullCatalog(false, signal.signal), { name: 'AbortError' });
  assert.equal(h.reads(), 1);
  await assert.rejects(h.fullCatalog(false, signal.signal), { name: 'AbortError' });
  assert.equal(h.reads(), 1);
});
