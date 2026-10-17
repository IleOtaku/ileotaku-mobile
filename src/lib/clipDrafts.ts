import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import { validDraftId, validateClip, type ClipDraft, type ClipSource } from './studio';
const queues = new Map<string, Promise<unknown>>();
function folder(uid: string, id: string) {
  if (!uid || !validDraftId(id)) throw Error('This draft cannot be opened.');
  return new Directory(Paths.document, 'clip-drafts', encodeURIComponent(uid), id);
}
function key(uid: string) { if (!uid) throw Error('Sign in to save a draft.'); return `ileotaku:clip-drafts:1:${uid}`; }
export function ownedSource(uid: string, id: string, uri: string) {
  return uri.startsWith(folder(uid, id).uri.replace(/\/$/, '') + '/') && !decodeURIComponent(uri).split('/').includes('..');
}
export async function readDrafts(uid: string): Promise<ClipDraft[]> {
  const raw = await AsyncStorage.getItem(key(uid));
  if (!raw) return [];
  const rows: unknown = JSON.parse(raw);
  if (!Array.isArray(rows)) throw Error('Your draft list couldn’t be read.');
  return rows.filter((row): row is ClipDraft => !!row && typeof row.id === 'string' && validDraftId(row.id) && typeof row.caption === 'string' && typeof row.updatedAt === 'string' && Number.isFinite(Date.parse(row.updatedAt)) && !!row.edits && (!row.source || (typeof row.source.uri === 'string' && ownedSource(uid, row.id, row.source.uri)))).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
function enqueue<T>(uid: string, action: () => Promise<T>): Promise<T> {
  const next = (queues.get(uid) ?? Promise.resolve()).catch(() => {}).then(action);
  queues.set(uid, next);
  void next.finally(() => { if (queues.get(uid) === next) queues.delete(uid); }).catch(() => {});
  return next;
}
export function saveDraft(uid: string, draft: ClipDraft) {
  if (!validDraftId(draft.id) || (draft.source && !ownedSource(uid, draft.id, draft.source.uri))) return Promise.reject(Error('This draft’s media belongs to another location.'));
  return enqueue(uid, async () => {
    const rows = await readDrafts(uid), exists = rows.some(row => row.id === draft.id);
    if (!exists && rows.length >= 10) throw Error('You have 10 drafts. Remove or publish one before saving another.');
    await AsyncStorage.setItem(key(uid), JSON.stringify([draft, ...rows.filter(row => row.id !== draft.id)]));
  });
}
export function deleteDraft(uid: string, id: string) {
  return enqueue(uid, async () => {
    const directory = folder(uid, id), rows = await readDrafts(uid);
    await AsyncStorage.setItem(key(uid), JSON.stringify(rows.filter(row => row.id !== id)));
    if (directory.exists) directory.delete();
  });
}
export async function importClip(uid: string, id: string, input: { uri: string; name: string; mimeType?: string; duration?: number; width?: number; height?: number }): Promise<ClipSource> {
  if (!/^(file|content):/.test(input.uri)) throw Error('Choose a video from your device.');
  const original = new File(input.uri);
  const mimeType = validateClip(input.name, input.mimeType, original.size);
  const directory = folder(uid, id); directory.create({ intermediates: true, idempotent: true });
  const destination = new File(directory, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${input.name.split('.').at(-1)!.toLowerCase()}`);
  await original.copy(destination);
  return { uri: destination.uri, name: input.name, size: destination.size, mimeType, ...(input.duration ? { duration: input.duration } : {}), ...(input.width ? { width: input.width } : {}), ...(input.height ? { height: input.height } : {}) };
}
export function sourceExists(source: ClipSource) { return new File(source.uri).exists; }
export function removeSource(uid: string, id: string, uri: string) {
  if (!ownedSource(uid, id, uri)) throw Error('This source belongs to another location.');
  const file = new File(uri); if (file.exists) file.delete();
}
