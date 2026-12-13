import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import { randomUUID } from 'expo-crypto';
import type { ChapterDraft } from '@/shared/webTypes';
import { copyReadyFile } from './localFiles';

export interface WritingPage { uri: string; url?: string; name: string; mimeType: string; fileName?: string }
export function writingKey(uid: string, workId: string, id: string) { return `ileotaku:writing:v1:${uid}:${workId}:${id}`; }
function folder(uid: string, workId: string, id: string) { return new Directory(Paths.document, 'writing', encodeURIComponent(uid), encodeURIComponent(workId), encodeURIComponent(id)); }
export async function keepWritingPage(uid: string, workId: string, id: string, page: WritingPage) {
  const root = folder(uid, workId, id); root.create({ intermediates: true, idempotent: true });
  const source = new File(page.uri);
  if (!source.exists || source.size > 15 * 1024 * 1024) throw Error('Choose images under 15 MB each.');
  const fileName = randomUUID() + (source.extension || '.jpg');
  const target = new File(root, fileName); await copyReadyFile(source, target);
  return { ...page, uri: target.uri, fileName };
}
export function restoreWritingPage(uid: string, workId: string, id: string, page: WritingPage) {
  if (page.url) return { ...page, uri: page.url };
  return page.fileName && /^[\w.-]+$/.test(page.fileName) ? { ...page, uri: new File(folder(uid, workId, id), page.fileName).uri } : page;
}
export async function localWritingDrafts(uid: string, workId: string): Promise<ChapterDraft[]> {
  const prefix = writingKey(uid, workId, '');
  const keys = (await AsyncStorage.getAllKeys()).filter(key => key.startsWith(prefix));
  if (!keys.length) return [];
  const rows = await AsyncStorage.multiGet(keys);
  return rows.flatMap(([key, raw]) => {
    try {
      const draft = JSON.parse(raw || '{}');
      if (!draft.updatedAt || (!draft.title && !draft.body && !draft.pages?.length)) return [];
      return [{ id: key.slice(prefix.length), title: draft.title || 'Untitled chapter', chapterNumber: Number(draft.number) || 1, content: draft.body || '', images: (draft.pages || []).map((page: WritingPage) => page.url || page.uri), coinPrice: Number(draft.price) || 0, savedAt: new Date(draft.updatedAt).toISOString() }];
    } catch { return []; }
  }).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}
