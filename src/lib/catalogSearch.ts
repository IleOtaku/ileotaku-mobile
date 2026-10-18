import type { PublishedSeries } from '@/shared/webTypes';

export type CatalogFilter = 'All worlds' | 'Stories' | 'Comics' | 'Originals';
export function normalizeSearch(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** Every word may match a different field; title matches take priority over descriptions. */
export function searchCatalog(works: PublishedSeries[], options: { search: string; filter: CatalogFilter; genre: string; sort: 'new' | 'popular' }) {
  const phrase = normalizeSearch(options.search), tokens = phrase.split(' ').filter(Boolean);
  return works.flatMap(work => {
    const format = work.format?.toLowerCase();
    if (options.filter === 'Stories' && format !== 'prose') return [];
    if (options.filter === 'Comics' && format === 'prose') return [];
    if (options.filter === 'Originals' && work.source !== 'creator') return [];
    if (options.genre !== 'All' && !work.genres?.includes(options.genre)) return [];
    const title = normalizeSearch(work.title ?? '');
    const author = normalizeSearch(`${work.authorName ?? ''} ${work.authorHandle ?? ''}`);
    const keywords = normalizeSearch(`${(work.genres ?? []).join(' ')} ${work.language ?? ''}`);
    const haystack = `${title} ${author} ${keywords} ${normalizeSearch(work.description ?? '')}`;
    if (!tokens.every(token => haystack.includes(token))) return [];
    const score = !phrase ? 0 : title === phrase ? 100 : title.startsWith(phrase) ? 80 : title.includes(phrase) ? 60 : author.includes(phrase) ? 40 : tokens.reduce((sum, token) => sum + (title.includes(token) ? 5 : 0), 0);
    return [{ work, score }];
  }).sort((a, b) => b.score - a.score || (options.sort === 'popular' ? (b.work.totalReads ?? 0) - (a.work.totalReads ?? 0) : 0) || (Date.parse(b.work.publishedAt) || 0) - (Date.parse(a.work.publishedAt) || 0) || a.work.id.localeCompare(b.work.id)).map(row => row.work);
}
