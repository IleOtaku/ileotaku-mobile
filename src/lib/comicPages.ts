/** Page board helpers for the comic studio. Kept free of React so they're easy to test. */
export const MAX_PAGES = 100;
type PageLike = { name: string; url?: string; width?: number; height?: number };

/** Natural file-name order: page2 before page10, 001 before 002. */
export function sortByName<T extends { name: string }>(pages: T[]): T[] {
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  return [...pages].sort((a, b) => collator.compare(a.name, b.name));
}

/**
 * Moves the selected pages as a block (keeping their own order) one step, or to the start or end.
 * Returns the new list and where the selected pages now sit.
 */
export function movePages<T>(pages: T[], selected: number[], to: 'up' | 'down' | 'start' | 'end') {
  const sel = [...new Set(selected)].filter(i => i >= 0 && i < pages.length).sort((a, b) => a - b);
  if (!sel.length) return { pages, selected: sel };
  const chosen = new Set(sel);
  if (to === 'start' || to === 'end') {
    const picked = sel.map(i => pages[i]!), rest = pages.filter((_, i) => !chosen.has(i));
    const out = to === 'start' ? [...picked, ...rest] : [...rest, ...picked];
    return { pages: out, selected: to === 'start' ? picked.map((_, i) => i) : picked.map((_, i) => rest.length + i) };
  }
  const out = [...pages], now = [...sel];
  if (to === 'up') {
    if (sel[0] === 0) return { pages, selected: sel };
    for (let k = 0; k < sel.length; k++) { const i = sel[k]!; [out[i - 1], out[i]] = [out[i]!, out[i - 1]!]; now[k] = i - 1; }
  } else {
    if (sel.at(-1) === pages.length - 1) return { pages, selected: sel };
    for (let k = sel.length - 1; k >= 0; k--) { const i = sel[k]!; [out[i + 1], out[i]] = [out[i]!, out[i + 1]!]; now[k] = i + 1; }
  }
  return { pages: out, selected: now };
}

/** What to fix (errors) or consider (tips) before publishing. */
export function comicChecks(pages: PageLike[]) {
  const out: { level: 'error' | 'tip'; text: string }[] = [];
  if (!pages.length) return out;
  if (pages.length > MAX_PAGES) out.push({ level: 'error', text: `Use up to ${MAX_PAGES} pages per chapter.` });
  const low = pages.map((p, i) => [p, i + 1] as const).filter(([p]) => p.width && p.width < 720).map(([, n]) => n);
  if (low.length) out.push({ level: 'tip', text: `Page${low.length === 1 ? '' : 's'} ${low.slice(0, 8).join(', ')}${low.length > 8 ? '…' : ''} ${low.length === 1 ? 'is' : 'are'} under 720px wide and may look soft on big phones.` });
  const tall = pages.map((p, i) => [p, i + 1] as const).filter(([p]) => p.width && p.height && p.height / p.width > 16).map(([, n]) => n);
  if (tall.length) out.push({ level: 'tip', text: `Page${tall.length === 1 ? '' : 's'} ${tall.slice(0, 8).join(', ')} ${tall.length === 1 ? 'is a very long strip' : 'are very long strips'}. Splitting into a few segments loads faster.` });
  const widths = [...new Set(pages.map(p => p.width).filter((w): w is number => !!w))];
  if (widths.length > 1 && Math.max(...widths) / Math.min(...widths) > 1.6) out.push({ level: 'tip', text: 'Your pages have quite different widths. Exporting them at one width keeps the scroll seamless.' });
  const waiting = pages.filter(p => !p.url).length;
  if (waiting) out.push({ level: 'tip', text: `${waiting} page${waiting === 1 ? '' : 's'} will upload when you save or publish.` });
  return out;
}
