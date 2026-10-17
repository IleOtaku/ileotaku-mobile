import type { EditingApp } from '@/shared/webTypes';

export const MAX_CLIP_BYTES = 100 * 1024 * 1024;
export const MIN_CLIP_SECONDS = 0.25;
export type ClipAspect = 'original' | '9:16' | '1:1' | '16:9';
export type ClipEdits = { start: number; end: number; cover: number; muted: boolean; aspect: ClipAspect };
export type UploadedClip = { url: string; publicId: string; duration: number; width: number; height: number; bytes: number };
export type ClipSource = { uri: string; name: string; size: number; mimeType: string; duration?: number; width?: number; height?: number; upload?: UploadedClip };
export type ClipDraft = { id: string; caption: string; source: ClipSource | null; edits: ClipEdits; editingApp: EditingApp | null; updatedAt: string };
export const initialEdits: ClipEdits = { start: 0, end: 0, cover: 0, muted: false, aspect: 'original' };
export const editingApps: { value: EditingApp; label: string }[] = [{ value: 'capcut', label: 'CapCut' }, { value: 'alightmotion', label: 'Alight Motion' }, { value: 'aftereffects', label: 'After Effects' }, { value: 'premiere', label: 'Premiere Pro' }, { value: 'other', label: 'Other' }];
export function validateClip(name: string, mimeType: string | undefined, size: number) {
  const extension = name.toLowerCase().split('.').at(-1);
  const types: Record<string, string> = { mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', m4v: 'video/x-m4v' };
  if (!extension || !types[extension] || (mimeType && !mimeType.startsWith('video/') && mimeType !== 'application/octet-stream')) throw Error('Choose an exported MP4, MOV, M4V or WebM video. Export your project from its editing app first.');
  if (!Number.isFinite(size) || size <= 0) throw Error('This clip is empty or cannot be read. Choose it again from Files.');
  if (size > MAX_CLIP_BYTES) throw Error('Choose a clip under 100 MB.');
  return types[extension]!;
}
export function normalizeEdits(edits: Partial<ClipEdits>, duration: number): ClipEdits {
  if (!Number.isFinite(duration) || duration < MIN_CLIP_SECONDS) throw Error('The clip needs at least a quarter of a second of playable video.');
  const finite = (value: number | undefined, fallback: number) => Number.isFinite(value) ? value! : fallback;
  const start = Math.max(0, Math.min(duration - MIN_CLIP_SECONDS, finite(edits.start, 0)));
  const end = Math.max(start + MIN_CLIP_SECONDS, Math.min(duration, finite(edits.end, duration) || duration));
  const cover = Math.max(start, Math.min(end - 0.001, finite(edits.cover, start)));
  return { start, end, cover, muted: edits.muted === true, aspect: ['9:16', '1:1', '16:9'].includes(edits.aspect ?? '') ? edits.aspect as ClipAspect : 'original' };
}
export function cloudinaryParts(url: string, cloudName: string) {
  const value = new URL(url);
  const prefix = `/${cloudName}/video/upload/`;
  if (value.protocol !== 'https:' || value.hostname !== 'res.cloudinary.com' || value.username || value.password || value.port || !value.pathname.startsWith(prefix) || value.search || value.hash) throw Error('This video is not from IleOtaku’s media service.');
  const asset = value.pathname.slice(prefix.length);
  if (!/^v\d+\//.test(asset) || /(?:^|\/)\.\.(?:\/|$)/.test(decodeURIComponent(asset))) throw Error('The uploaded clip returned an invalid asset address.');
  return { origin: `${value.origin}${prefix}`, asset };
}
const seconds = (value: number) => String(Math.round(value * 1000) / 1000);
export function cropTransform(aspect: ClipAspect) { return aspect === 'original' ? '' : `c_crop,ar_${aspect},g_center/`; }
export function clipDelivery(upload: UploadedClip, edits: ClipEdits, cloudName: string) {
  const { origin, asset } = cloudinaryParts(upload.url, cloudName), edit = normalizeEdits(edits, upload.duration);
  const portrait = edit.aspect === '9:16' || (edit.aspect === 'original' && upload.height > upload.width);
  const bounds = edit.aspect === '1:1' ? 'w_1080,h_1080' : portrait ? 'w_1080,h_1920' : 'w_1920,h_1080';
  const crop = cropTransform(edit.aspect);
  return {
    videoUrl: `${origin}so_${seconds(edit.start)},eo_${seconds(edit.end)}/${crop}c_limit,${bounds}/${edit.muted ? 'ac_none/' : ''}q_auto:good,f_mp4/${asset.replace(/\.[^/.]+$/, '.mp4')}`,
    posterUrl: `${origin}so_${seconds(edit.cover)}/${crop}c_limit,w_720,h_1280/q_auto,f_jpg/${asset.replace(/\.[^/.]+$/, '.jpg')}`,
    duration: edit.end - edit.start,
  };
}
export function validDraftId(id: string) { return /^[A-Za-z0-9_-]{12,80}$/.test(id); }
export function clock(seconds: number) { const n = Math.max(0, Number.isFinite(seconds) ? seconds : 0); return `${Math.floor(n / 60)}:${(n % 60).toFixed(1).padStart(4, '0')}`; }
