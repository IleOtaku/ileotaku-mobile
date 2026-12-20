const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { load } = require('./test-support.cjs');

test('Listen mode reads every word, skips markdown marks and scene breaks', () => {
  const { speechChunks, spokenText } = load('src/lib/speech.ts');
  const text = 'First sentence. Second one! ' + 'word '.repeat(80).trim() + '.';
  const chunks = speechChunks(text, 120);
  assert.ok(chunks.every(c => c.length <= 120));
  assert.equal(chunks.join(' ').replace(/\s+/g, ''), text.replace(/\s+/g, ''));
  assert.equal(spokenText('## The gate'), 'The gate');
  assert.equal(spokenText('She **ran**, *fast*.'), 'She ran, fast.');
  assert.equal(spokenText('---'), '');
});

test('Listen mode is Platinum, prose only, and stops when the reader closes', () => {
  const reader = fs.readFileSync('src/app/read/[workId]/[chapterId].tsx', 'utf8');
  assert.match(reader, /useListenMode\(prose \? rows : \[\], hasPlatinum\(reader\), follow\)/);
  assert.match(reader, /<ListenBar listen=\{listen\}/);
  const listen = fs.readFileSync('src/components/ListenMode.tsx', 'utf8');
  assert.match(listen, /useEffect\(\(\) => \(\) => \{ run\.current\+\+; void Speech\.stop\(\); \}, \[\]\)/);
  assert.match(listen, /if \(!member\)[\s\S]*router\.push\('\/pricing'\)/);
});

test('Early-access chapters show the Platinum gate, not an error', () => {
  const unlock = load('src/components/UnlockChapter.tsx', {
    react: { useState: v => [v, () => {}] }, 'react/jsx-runtime': { jsx: () => null, jsxs: () => null, Fragment: 'f' }, 'react-native': {}, 'expo-router': { router: {} }, '@/providers/Session': {}, '@/lib/api': {},
    '@/lib/policy': {}, './ui': {}, '@/lib/distribution': {},
  });
  const now = Date.parse('2026-12-21T00:00:00Z');
  assert.equal(unlock.earlyAccessLabel('2026-12-21T05:00:00Z', now), 'Free for everyone in 5 hours');
  assert.equal(unlock.earlyAccessLabel('2026-12-24T00:00:00Z', now), 'Free for everyone in 3 days');
  assert.equal(unlock.earlyAccessLabel('2026-12-20T00:00:00Z', now), '');
  const reader = fs.readFileSync('src/app/read/[workId]/[chapterId].tsx', 'utf8');
  assert.match(reader, /error\.status === 403\) return 'early'/);
  assert.match(reader, /<EarlyAccessGate chapter=/);
});
