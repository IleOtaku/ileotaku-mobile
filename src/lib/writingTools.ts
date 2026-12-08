import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * The writing studio's tools. Chapters are plain text in the format every IleOtaku reader shows:
 * paragraphs split by a blank line, **bold**, *italic*, "## " headings and "---" scene breaks.
 */

export interface TextStats {
  words: number;
  characters: number;
  paragraphs: number;
  sentences: number;
  dialogue: number;
  averageSentence: number;
  readingMinutes: number;
  readability: number;
  readabilityLabel: string;
}

const wordsOf = (text: string) => text.replace(/[*#]/g, ' ').match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? [];
export function countWords(text: string) { return wordsOf(text).length; }

function syllables(word: string) {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 0;
  if (w.length <= 3) return 1;
  const groups = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '').match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups?.length ?? 1);
}

export function textStats(text: string): TextStats {
  const words = wordsOf(text), clean = text.trim();
  const paragraphs = clean ? clean.split(/\n\s*\n/).filter(p => p.trim() && p.trim() !== '---').length : 0;
  const sentences = clean ? Math.max(1, (clean.match(/[.!?…]+(?=\s|["”’)*_]|$)/g) ?? []).length) : 0;
  const quoted = (text.match(/["“][^"”]*["”]/g) ?? []).join(' ');
  const dialogue = words.length ? Math.round(countWords(quoted) / words.length * 100) : 0;
  const averageSentence = sentences ? Math.round(words.length / sentences * 10) / 10 : 0;
  const syl = words.reduce((n, w) => n + syllables(w), 0);
  const flesch = words.length && sentences ? 206.835 - 1.015 * (words.length / sentences) - 84.6 * (syl / words.length) : 0;
  const readability = Math.round(Math.max(0, Math.min(100, flesch)));
  const readabilityLabel = !words.length ? '—' : readability >= 80 ? 'Very easy' : readability >= 65 ? 'Easy' : readability >= 50 ? 'Fairly easy' : readability >= 35 ? 'Literary' : 'Dense';
  return { words: words.length, characters: text.length, paragraphs, sentences, dialogue, averageSentence, readingMinutes: Math.max(words.length ? 1 : 0, Math.round(words.length / 220)), readability, readabilityLabel };
}

export type Selection = { start: number; end: number };
export type Format = 'bold' | 'italic' | 'heading' | 'break' | 'dialogue' | 'dash' | 'ellipsis';

/** Applies a toolbar action at the cursor or around the selection, returning the new text and cursor. */
export function applyFormat(text: string, sel: Selection, kind: Format): { text: string; selection: Selection } {
  const start = Math.max(0, Math.min(sel.start, sel.end, text.length)), end = Math.min(text.length, Math.max(sel.start, sel.end));
  const picked = text.slice(start, end), before = text.slice(0, start), after = text.slice(end);
  const wrap = (mark: string) => {
    if (picked.startsWith(mark) && picked.endsWith(mark) && picked.length >= mark.length * 2) {
      const inner = picked.slice(mark.length, picked.length - mark.length);
      return { text: before + inner + after, selection: { start, end: start + inner.length } };
    }
    if (before.endsWith(mark) && after.startsWith(mark)) return { text: before.slice(0, -mark.length) + picked + after.slice(mark.length), selection: { start: start - mark.length, end: end - mark.length } };
    const inner = picked || (mark === '**' ? 'bold' : 'italic');
    return { text: before + mark + inner + mark + after, selection: { start: start + mark.length, end: start + mark.length + inner.length } };
  };
  switch (kind) {
    case 'bold': return wrap('**');
    case 'italic': return wrap('*');
    case 'heading': {
      const lineStart = text.lastIndexOf('\n', start - 1) + 1;
      if (text.startsWith('## ', lineStart)) return { text: text.slice(0, lineStart) + text.slice(lineStart + 3), selection: { start: Math.max(lineStart, start - 3), end: Math.max(lineStart, end - 3) } };
      return { text: text.slice(0, lineStart) + '## ' + text.slice(lineStart), selection: { start: start + 3, end: end + 3 } };
    }
    case 'break': {
      const lead = before.trimEnd(), insert = `${lead ? '\n\n' : ''}---\n\n`;
      const next = lead + insert + after.trimStart();
      return { text: next, selection: { start: lead.length + insert.length, end: lead.length + insert.length } };
    }
    case 'dialogue': {
      const inner = picked;
      return { text: before + '“' + inner + '”' + after, selection: { start: start + 1, end: start + 1 + inner.length } };
    }
    case 'dash': return { text: before + '—' + after, selection: { start: start + 1, end: start + 1 } };
    case 'ellipsis': return { text: before + '…' + after, selection: { start: start + 1, end: start + 1 } };
  }
}

/** Typographic tidy: curly quotes, em dashes, ellipses, no trailing spaces, at most one blank line. */
export function tidy(text: string) {
  return text
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/ ?--(?!-) ?/g, '—')
    .replace(/\.\.\./g, '…')
    .replace(/(^|[\s(\[{—-])"/g, '$1“').replace(/"/g, '”')
    .replace(/(^|[\s(\[{—-])'/g, '$1‘').replace(/'/g, '’');
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function findAll(text: string, query: string, matchCase = false) {
  if (!query) return [] as number[];
  const re = new RegExp(escape(query), matchCase ? 'g' : 'gi'), out: number[] = [];
  for (let m = re.exec(text); m && out.length < 500; m = re.exec(text)) out.push(m.index);
  return out;
}
export function replaceAll(text: string, query: string, replacement: string, matchCase = false) {
  if (!query) return { text, count: 0 };
  const count = findAll(text, query, matchCase).length;
  return { text: text.replace(new RegExp(escape(query), matchCase ? 'g' : 'gi'), () => replacement), count };
}

/** The "## " headings in a chapter, for the outline. */
export function outline(text: string) {
  const out: { title: string; at: number }[] = [];
  const re = /^## (.+)$/gm;
  for (let m = re.exec(text); m; m = re.exec(text)) out.push({ title: m[1]!.trim(), at: m.index });
  return out;
}

/* ------------------------------------------------------------ version history */

export interface Snapshot { at: string; title: string; text: string; words: number; label?: string }
export const MAX_SNAPSHOTS = 25;
const historyKey = (uid: string, workId: string, chapterId: string) => `ileotaku:writing-history:v1:${uid}:${workId}:${chapterId}`;

/** Adds a version unless it matches the latest; keeps the newest few, but never drops a labelled one first. */
export function addSnapshot(list: Snapshot[], snap: Snapshot): Snapshot[] {
  const last = list[0];
  if (last && last.text === snap.text && last.title === snap.title) return snap.label && !last.label ? [{ ...last, label: snap.label }, ...list.slice(1)] : list;
  const next = [snap, ...list];
  while (next.length > MAX_SNAPSHOTS) {
    const drop = next.map((s, i) => [s, i] as const).reverse().find(([s]) => !s.label)?.[1] ?? next.length - 1;
    next.splice(drop, 1);
  }
  return next;
}
export async function readHistory(uid: string, workId: string, chapterId: string): Promise<Snapshot[]> {
  try {
    const raw = await AsyncStorage.getItem(historyKey(uid, workId, chapterId));
    const rows: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(rows) ? rows.filter((s): s is Snapshot => !!s && typeof (s as Snapshot).text === 'string' && typeof (s as Snapshot).at === 'string') : [];
  } catch { return []; }
}
export async function recordSnapshot(uid: string, workId: string, chapterId: string, snap: Omit<Snapshot, 'at' | 'words'>) {
  const list = addSnapshot(await readHistory(uid, workId, chapterId), { ...snap, at: new Date().toISOString(), words: countWords(snap.text) });
  await AsyncStorage.setItem(historyKey(uid, workId, chapterId), JSON.stringify(list));
  return list;
}

/** A word-level summary of what changed between two versions: added and removed word counts. */
export function changeSize(from: string, to: string) {
  const a = wordsOf(from), b = wordsOf(to), counts = new Map<string, number>();
  for (const w of a) counts.set(w, (counts.get(w) ?? 0) + 1);
  let kept = 0;
  for (const w of b) { const n = counts.get(w) ?? 0; if (n > 0) { kept++; counts.set(w, n - 1); } }
  return { added: b.length - kept, removed: a.length - kept };
}

/* ------------------------------------------------------------ goals and streaks */

export interface WritingGoals { daily: number; days: Record<string, number> }
const goalKey = (uid: string) => `ileotaku:writing-goals:v1:${uid}`;
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export async function readGoals(uid: string): Promise<WritingGoals> {
  try {
    const raw = await AsyncStorage.getItem(goalKey(uid)), v = raw ? JSON.parse(raw) as Partial<WritingGoals> : {};
    return { daily: typeof v.daily === 'number' && v.daily > 0 ? Math.min(20000, Math.round(v.daily)) : 500, days: v.days && typeof v.days === 'object' ? v.days : {} };
  } catch { return { daily: 500, days: {} }; }
}
export async function saveGoals(uid: string, goals: WritingGoals) {
  // Keep a year of history.
  const keep = Object.entries(goals.days).sort(([a], [b]) => b.localeCompare(a)).slice(0, 366);
  await AsyncStorage.setItem(goalKey(uid), JSON.stringify({ daily: goals.daily, days: Object.fromEntries(keep) }));
}
/** Adds the words written in this session to today's total (deletions never count against you). */
export function creditWords(goals: WritingGoals, words: number, today = dayKey()): WritingGoals {
  if (words <= 0) return goals;
  return { ...goals, days: { ...goals.days, [today]: (goals.days[today] ?? 0) + Math.round(words) } };
}
/** Days in a row, ending today or yesterday, that met the daily goal. */
export function streak(goals: WritingGoals, today = new Date()) {
  let n = 0;
  const d = new Date(today);
  if ((goals.days[dayKey(d)] ?? 0) < goals.daily) d.setDate(d.getDate() - 1);
  while ((goals.days[dayKey(d)] ?? 0) >= goals.daily) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

/* ------------------------------------------------------------ story bible */

export type BibleKind = 'character' | 'place' | 'lore' | 'plot';
export interface BibleEntry { id: string; kind: BibleKind; name: string; detail: string; updatedAt: string }
const bibleKey = (uid: string, workId: string) => `ileotaku:story-bible:v1:${uid}:${workId}`;
export async function readBible(uid: string, workId: string): Promise<BibleEntry[]> {
  try {
    const raw = await AsyncStorage.getItem(bibleKey(uid, workId)), rows: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(rows) ? rows.filter((r): r is BibleEntry => !!r && typeof (r as BibleEntry).name === 'string') : [];
  } catch { return []; }
}
export async function saveBible(uid: string, workId: string, entries: BibleEntry[]) {
  await AsyncStorage.setItem(bibleKey(uid, workId), JSON.stringify(entries.slice(0, 300).map(e => ({ ...e, name: e.name.slice(0, 80), detail: e.detail.slice(0, 4000) }))));
}
/** Bible names that appear in the text, so the side panel can show who's in this chapter. */
export function mentioned(entries: BibleEntry[], text: string) {
  const lower = text.toLowerCase();
  return entries.filter(e => e.name.trim().length > 1 && lower.includes(e.name.trim().toLowerCase()));
}
