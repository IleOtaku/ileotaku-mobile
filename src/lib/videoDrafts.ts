import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import { validDraftId, validateClip, type ClipSource } from './studio';
import type { VideoProject } from './videoProject';

/** Video editor projects live on this device: the JSON in AsyncStorage, the clips copied into
 * the app's own documents folder so a project survives the gallery file being moved. */
export const MAX_PROJECTS = 12;
const queues = new Map<string, Promise<unknown>>();
function key(uid: string) { if (!uid) throw Error('Sign in to save a project.'); return `ileotaku:video-projects:1:${uid}`; }
function folder(uid: string, id: string) {
  if (!uid || !validDraftId(id)) throw Error('This project cannot be opened.');
  return new Directory(Paths.document, 'video-projects', encodeURIComponent(uid), id);
}
export function ownedClip(uid: string, id: string, uri: string) {
  return uri.startsWith(folder(uid, id).uri.replace(/\/$/, '') + '/') && !decodeURIComponent(uri).split('/').includes('..');
}
function wellFormed(uid: string, row: unknown): row is VideoProject {
  const p = row as VideoProject;
  return !!p && typeof p.id === 'string' && validDraftId(p.id) && Array.isArray(p.clips) && Array.isArray(p.texts) && typeof p.updatedAt === 'string'
    && p.clips.every(c => c && typeof c.source?.uri === 'string' && ownedClip(uid, p.id, c.source.uri));
}
export async function readProjects(uid: string): Promise<VideoProject[]> {
  const raw = await AsyncStorage.getItem(key(uid));
  if (!raw) return [];
  const rows: unknown = JSON.parse(raw);
  return Array.isArray(rows) ? rows.filter((r): r is VideoProject => wellFormed(uid, r)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) : [];
}
function enqueue<T>(uid: string, action: () => Promise<T>): Promise<T> {
  const next = (queues.get(uid) ?? Promise.resolve()).catch(() => {}).then(action);
  queues.set(uid, next);
  void next.finally(() => { if (queues.get(uid) === next) queues.delete(uid); }).catch(() => {});
  return next;
}
export function saveProject(uid: string, project: VideoProject) {
  if (!wellFormed(uid, project)) return Promise.reject(Error('This project’s clips belong to another location.'));
  return enqueue(uid, async () => {
    const rows = await readProjects(uid);
    if (!rows.some(r => r.id === project.id) && rows.length >= MAX_PROJECTS) throw Error(`You have ${MAX_PROJECTS} projects. Publish or delete one first.`);
    await AsyncStorage.setItem(key(uid), JSON.stringify([project, ...rows.filter(r => r.id !== project.id)]));
  });
}
export function deleteProject(uid: string, id: string) {
  return enqueue(uid, async () => {
    const rows = await readProjects(uid);
    await AsyncStorage.setItem(key(uid), JSON.stringify(rows.filter(r => r.id !== id)));
    const dir = folder(uid, id);
    if (dir.exists) dir.delete();
  });
}
/** Copies a picked video into the project's folder. */
export async function importProjectClip(uid: string, id: string, input: { uri: string; name: string; mimeType?: string; duration?: number; width?: number; height?: number }): Promise<ClipSource> {
  if (!/^(file|content|ph):/.test(input.uri)) throw Error('Choose a video from your device.');
  const original = new File(input.uri);
  const mimeType = validateClip(input.name, input.mimeType, original.size);
  const dir = folder(uid, id); dir.create({ intermediates: true, idempotent: true });
  const destination = new File(dir, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${input.name.split('.').at(-1)!.toLowerCase()}`);
  await original.copy(destination);
  return { uri: destination.uri, name: input.name, size: destination.size, mimeType, ...(input.duration ? { duration: input.duration } : {}), ...(input.width ? { width: input.width } : {}), ...(input.height ? { height: input.height } : {}) };
}
/** Clips no longer used by the project (after delete/undo history is cleared). */
export function pruneClips(uid: string, project: VideoProject) {
  const dir = folder(uid, project.id);
  if (!dir.exists) return;
  const used = new Set(project.clips.map(c => c.source.uri));
  for (const item of dir.list()) if (item instanceof File && !used.has(item.uri)) item.delete();
}
export function clipExists(source: ClipSource) { return new File(source.uri).exists; }
