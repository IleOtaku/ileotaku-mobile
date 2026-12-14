import type { PublishedSeries, ReadingProgressEntry } from '@/shared/webTypes';

export type ReaderTheme = 'night' | 'sepia' | 'paper' | 'midnight' | 'sakura' | 'matrix';
export type ExperiencePreferences = {
  motion: 'system' | 'reduced';
  haptics: boolean;
  autoplay: boolean;
  feedSound: boolean;
  volumeUnmutes: boolean;
  interfaceSounds: boolean;
  soundVolume: number;
  microphoneInput: 'automatic' | 'device';
  chatTextSize: number;
  compactChats: boolean;
  readerTheme: ReaderTheme;
  readerHD: boolean;
  fontSize: number;
  lineHeight: number;
  /** Comics one page at a time, swiping sideways (the website's paged mode), instead of a vertical scroll. */
  comicPaged: boolean;
};
export const defaultPreferences: ExperiencePreferences = { motion: 'system', haptics: true, autoplay: true, feedSound: true, volumeUnmutes: true, interfaceSounds: true, soundVolume: 0.7, microphoneInput: 'automatic', chatTextSize: 15, compactChats: false, readerTheme: 'night', readerHD: false, fontSize: 18, lineHeight: 1.85, comicPaged: false };
export function normalizePreferences(value: Partial<ExperiencePreferences> | null): ExperiencePreferences {
  return {
    motion: value?.motion === 'reduced' ? 'reduced' : 'system',
    haptics: typeof value?.haptics === 'boolean' ? value.haptics : true,
    autoplay: typeof value?.autoplay === 'boolean' ? value.autoplay : true,
    feedSound: typeof value?.feedSound === 'boolean' ? value.feedSound : true,
    volumeUnmutes: typeof value?.volumeUnmutes === 'boolean' ? value.volumeUnmutes : true,
    interfaceSounds: typeof value?.interfaceSounds === 'boolean' ? value.interfaceSounds : true,
    soundVolume: Number.isFinite(value?.soundVolume) ? Math.max(0, Math.min(1, value!.soundVolume!)) : 0.7,
    microphoneInput: value?.microphoneInput === 'device' ? 'device' : 'automatic',
    chatTextSize: Number.isFinite(value?.chatTextSize) ? Math.max(13, Math.min(22, value!.chatTextSize!)) : 15,
    compactChats: value?.compactChats === true,
    readerTheme: ['paper', 'sepia', 'midnight', 'sakura', 'matrix'].includes(value?.readerTheme || '') ? value!.readerTheme! : 'night',
    readerHD: value?.readerHD === true,
    fontSize: Number.isFinite(value?.fontSize) ? Math.max(14, Math.min(28, value!.fontSize!)) : 18,
    lineHeight: Number.isFinite(value?.lineHeight) ? Math.max(1.5, Math.min(2.2, value!.lineHeight!)) : 1.85,
    comicPaged: value?.comicPaged === true,
  };
}
export const readerPalettes = {
  night: { background: '#0c0a07', text: '#f5ede0', muted: '#ab9981', surface: '#211b13', accent: '#e4b957', border: '#34291b' },
  sepia: { background: '#e8dbc0', text: '#3e3022', muted: '#74634d', surface: '#ded0b0', accent: '#805125', border: '#cbb997' },
  paper: { background: '#f8f6ef', text: '#272923', muted: '#6c7067', surface: '#eeece3', accent: '#6b582c', border: '#d9d8cf' },
  midnight: { background: '#080f23', text: '#dde9ff', muted: '#91a0bc', surface: '#14203c', accent: '#a6bfff', border: '#27375a' },
  sakura: { background: '#271923', text: '#ffe8f2', muted: '#c69ead', surface: '#392533', accent: '#ffb7d4', border: '#654052' },
  matrix: { background: '#07120b', text: '#c7f6d3', muted: '#75a781', surface: '#12251a', accent: '#7cef98', border: '#294a34' },
} as const;
export function readingStatus(entry?: ReadingProgressEntry) {
  if (!entry || !Number.isFinite(entry.progress) || entry.progress <= 0) return 'Unread' as const;
  return entry.progress >= 100 ? 'Finished' as const : 'Reading' as const;
}
export function readingPercent(chapterIndex: number, chapterCount: number, paragraphIndex: number, paragraphCount: number, chapterFinished = false) {
  if (chapterCount <= 0 || paragraphCount <= 0) return 0;
  return Math.max(0, Math.min(100, Math.floor((Math.max(0, chapterIndex) + (chapterFinished ? 1 : Math.min(0.99, (Math.max(0, paragraphIndex) + 1) / paragraphCount))) / chapterCount * 100)));
}
export function restoreParagraph(entry: ReadingProgressEntry | undefined, chapterIndex: number, paragraphCount: number) {
  if (!entry || entry.chapterIndex !== chapterIndex || !Number.isFinite(entry.paragraphIndex) || paragraphCount <= 0) return 0;
  return Math.max(0, Math.min(paragraphCount - 1, Math.floor(entry.paragraphIndex!)));
}
export function recentReads(progress: Record<string, ReadingProgressEntry> = {}) {
  return Object.entries(progress).filter(([, entry]) => readingStatus(entry) === 'Reading').sort((a, b) => (Date.parse(b[1].updatedAt) || 0) - (Date.parse(a[1].updatedAt) || 0));
}
export function filterLibrary(works: PublishedSeries[], progress: Record<string, ReadingProgressEntry>, status: string, search: string, sort: 'recent' | 'title') {
  const phrase = search.trim().toLocaleLowerCase();
  return works.filter(work => (status === 'All' || readingStatus(progress[work.id]) === status) && `${work.title} ${work.authorName}`.toLocaleLowerCase().includes(phrase)).sort((a, b) => sort === 'title' ? a.title.localeCompare(b.title) : (Date.parse(progress[b.id]?.updatedAt ?? '') || 0) - (Date.parse(progress[a.id]?.updatedAt ?? '') || 0));
}
