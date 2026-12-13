import { Directory, File, Paths } from 'expo-file-system';
import { randomUUID } from 'expo-crypto';
import type { PublishedChapter, PublishedSeries, UserProfile } from '@/shared/webTypes';
import { chapterContent } from './data';
import { firebase } from './firebase';
import { hasPlatinum } from './accountPreferences';
import { isPublicContent, safeMediaUrl } from './policy';

export interface OfflineChapter {
  version: 1;
  uid: string;
  work: PublishedSeries;
  list: PublishedChapter[];
  chapterId: string;
  body: { content: string; images: string[] };
  downloadedAt: string;
  sizeBytes: number;
  cover?: string;
}
export interface DownloadProgress { workId: string; title: string; chapter: string; completed: number; total: number; page: number; pages: number }
function owner(uid: string) { if (firebase().auth.currentUser?.uid !== uid) throw Error('Sign in to the account that saved this book.'); }
function root(uid: string) { return new Directory(Paths.document, 'books-v1', 'user-' + encodeURIComponent(uid)); }
function chapterFolder(uid: string, workId: string, chapterId: string) { return new Directory(root(uid), 'work-' + encodeURIComponent(workId), 'chapter-' + encodeURIComponent(chapterId)); }
function manifest(folder: Directory) { return new File(folder, 'chapter.json'); }
const localName = (name: string) => /^(page-\d+\.image|cover\.image)$/.test(name);
function parse(raw: string, uid: string): OfflineChapter {
  const entry = JSON.parse(raw) as OfflineChapter;
  if (entry.version !== 1 || entry.uid !== uid || !entry.work?.id || !entry.chapterId || !Array.isArray(entry.list) || !Array.isArray(entry.body?.images) || typeof entry.body.content !== 'string' || entry.body.images.some(name => !localName(name))) throw Error('This saved chapter is incomplete. Download it again.');
  return entry;
}
export async function listDownloads(uid: string): Promise<OfflineChapter[]> {
  owner(uid);
  const directory = root(uid);
  if (!directory.exists) return [];
  const result: OfflineChapter[] = [];
  for (const work of directory.list()) {
    if (!(work instanceof Directory) || !work.name.startsWith('work-')) continue;
    for (const chapter of work.list()) {
      if (!(chapter instanceof Directory) || !chapter.name.startsWith('chapter-')) continue;
      const file = manifest(chapter);
      if (!file.exists) continue;
      try { result.push(parse(await file.text(), uid)); } catch { /* incomplete downloads are never advertised as available */ }
    }
  }
  owner(uid);
  return result.sort((a, b) => b.downloadedAt.localeCompare(a.downloadedAt));
}
export async function readDownloadedChapter(uid: string, workId: string, chapterId: string) {
  owner(uid);
  const directory = chapterFolder(uid, workId, chapterId), file = manifest(directory);
  if (!file.exists) return null;
  const entry = parse(await file.text(), uid);
  if (entry.work.id !== workId || entry.chapterId !== chapterId) throw Error('This saved chapter does not match the book.');
  const images = entry.body.images.map(name => {
    const image = new File(directory, name);
    if (!image.exists || !image.size) throw Error('A saved page is missing. Download this chapter again.');
    return image.uri;
  });
  owner(uid);
  return { ...entry, body: { ...entry.body, images }, offline: true as const };
}
async function downloadImage(url: string, destination: File, signal: AbortSignal) {
  const remote = safeMediaUrl(url);
  if (!remote) throw Error('This page has no valid image.');
  const task = File.createDownloadTask(remote, destination, { signal, sessionType: 'foreground' });
  try {
    const file = await task.downloadAsync();
    if (!file || !file.exists || file.size <= 0) throw Error('A page could not be saved. Try again.');
    return file.size;
  } finally { task.release(); }
}
/** Each chapter becomes visible only after every page is saved and the manifest commits. */
export async function downloadBook(uid: string, profile: UserProfile, work: PublishedSeries, list: PublishedChapter[], ids: string[], signal: AbortSignal, progress: (value: DownloadProgress) => void) {
  owner(uid);
  if (!hasPlatinum(profile)) throw Error('Book downloads are included with Platinum.');
  if (!isPublicContent(work, profile.isAdult)) throw Error('This book is unavailable for this account.');
  const chosen = list.filter(chapter => ids.includes(chapter.id));
  if (!chosen.length) throw Error('Choose at least one published chapter.');
  let completed = 0;
  for (const chapter of chosen) {
    signal.throwIfAborted(); owner(uid);
    const status: DownloadProgress = { workId: work.id, title: work.title, chapter: chapter.title || `Chapter ${chapter.chapterNumber}`, completed, total: chosen.length, page: 0, pages: 0 };
    progress(status);
    const existing = await readDownloadedChapter(uid, work.id, chapter.id).catch(() => null);
    if (existing) { completed++; progress({ ...status, completed }); continue; }
    if (Paths.availableDiskSpace < 10 * 1024 ** 2) throw Error('Your phone is low on space. Remove a download and try again.');
    const destination = chapterFolder(uid, work.id, chapter.id);
    const staging = new Directory(root(uid), 'draft-' + randomUUID());
    const stagingUri = staging.uri;
    staging.create({ intermediates: true, idempotent: true });
    try {
      // Authenticated web endpoint enforces the same chapter locks and adult gate.
      const body = await chapterContent(work.id, chapter.id, signal);
      const images: string[] = []; let bytes = 0;
      status.pages = body.images.length;
      for (let index = 0; index < body.images.length; index++) {
        signal.throwIfAborted(); owner(uid);
        const name = `page-${index}.image`;
        bytes += await downloadImage(body.images[index]!, new File(staging, name), signal);
        images.push(name); progress({ ...status, page: index + 1 });
      }
      let cover: string | undefined;
      if (safeMediaUrl(work.coverImage)) {
        try { bytes += await downloadImage(work.coverImage, new File(staging, 'cover.image'), signal); cover = 'cover.image'; } catch { signal.throwIfAborted(); }
      }
      owner(uid); signal.throwIfAborted();
      const entry: OfflineChapter = { version: 1, uid, work, list, chapterId: chapter.id, body: { content: body.content, images }, downloadedAt: new Date().toISOString(), sizeBytes: bytes + new TextEncoder().encode(body.content).byteLength, ...(cover ? { cover } : {}) };
      manifest(staging).write(JSON.stringify(entry));
      destination.parentDirectory.create({ intermediates: true, idempotent: true });
      if (destination.exists) destination.delete();
      await staging.move(destination);
      if (!manifest(destination).exists) throw Error('The chapter could not be saved. Try the download again.');
      completed++; progress({ ...status, page: body.images.length, completed });
    } finally {
      // move() changes staging.uri. Cleanup must only ever target the original temporary folder.
      const unfinished = new Directory(stagingUri);
      try { if (unfinished.exists) unfinished.delete(); } catch { /* Retry temporary cleanup on the next launch; preserve the original error. */ }
    }
  }
}
export function downloadCover(entry: OfflineChapter) {
  if (!entry.cover || !localName(entry.cover)) return safeMediaUrl(entry.work.coverImage);
  const file = new File(chapterFolder(entry.uid, entry.work.id, entry.chapterId), entry.cover);
  return file.exists ? file.uri : safeMediaUrl(entry.work.coverImage);
}
export function deleteDownload(uid: string, workId: string, chapterId: string) {
  owner(uid); const folder = chapterFolder(uid, workId, chapterId); if (folder.exists) folder.delete();
}
export function clearDownloads(uid: string) { owner(uid); const directory = root(uid); if (directory.exists) directory.delete(); }
export function cleanInterruptedDownloads(uid: string) {
  owner(uid); const directory = root(uid); if (!directory.exists) return;
  for (const item of directory.list()) if (item instanceof Directory && item.name.startsWith('draft-')) item.delete();
}
