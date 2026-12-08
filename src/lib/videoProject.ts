import type { EditingApp } from '@/shared/webTypes';
import { cloudinaryParts, type ClipSource, type UploadedClip } from './studio';

/**
 * The video editor's project model. A project is an ordered list of trimmed clips plus text,
 * one music track and a look (filter, adjustments, frame). Phones don't render it: the whole
 * project compiles to ONE Cloudinary transformation that splices the uploaded clips and applies
 * every edit, so what's published is a normal MP4 the website and app already play.
 */
export const MAX_PROJECT_CLIPS = 12;
export const MAX_PROJECT_SECONDS = 180;
export const MIN_PIECE_SECONDS = 0.3;
export const MAX_TEXTS = 10;
export const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

export type ProjectAspect = '9:16' | '1:1' | '16:9';
export type ProjectFit = 'fill' | 'fit' | 'blur';
export type FilterId = 'original' | 'vivid' | 'cinema' | 'mono' | 'warm' | 'cool' | 'vintage' | 'dream' | 'noir' | 'pop';
export type TextStyleId = 'classic' | 'bold' | 'comic' | 'script' | 'typewriter';
export type TextPosition = 'top' | 'middle' | 'bottom';

export interface ProjectClip {
  id: string;
  source: ClipSource;
  /** Trim, in seconds of the source file. */
  start: number;
  end: number;
  speed: number;
  /** Percent of original loudness: 0 (silent) to 200. */
  volume: number;
  reverse: boolean;
  fadeIn: boolean;
  fadeOut: boolean;
}
export interface TextLayer {
  id: string;
  text: string;
  /** Seconds on the finished video's timeline. */
  start: number;
  end: number;
  position: TextPosition;
  style: TextStyleId;
  color: string;
  size: 's' | 'm' | 'l';
  background: boolean;
}
export interface MusicLayer {
  soundId?: string;
  title: string;
  url: string;
  /** Where in the song to start, in seconds. */
  offset: number;
  /** Percent, 0–200. */
  volume: number;
}
export interface Adjust { brightness: number; contrast: number; saturation: number; vignette: boolean }
export interface VideoProject {
  id: string;
  clips: ProjectClip[];
  texts: TextLayer[];
  music: MusicLayer | null;
  aspect: ProjectAspect;
  fit: ProjectFit;
  filter: FilterId;
  adjust: Adjust;
  /** Seconds on the finished timeline used for the cover. */
  cover: number;
  caption: string;
  editingApp: EditingApp | null;
  updatedAt: string;
}

export const FILTERS: { id: FilterId; label: string; effects: string[]; preview: { brightness?: number; contrast?: number; saturate?: number; grayscale?: number; sepia?: number; hue?: number } }[] = [
  { id: 'original', label: 'Original', effects: [], preview: {} },
  { id: 'vivid', label: 'Vivid', effects: ['e_saturation:45', 'e_contrast:10'], preview: { saturate: 1.45, contrast: 1.1 } },
  { id: 'cinema', label: 'Cinema', effects: ['e_saturation:-25', 'e_contrast:20', 'e_vignette:30'], preview: { saturate: 0.75, contrast: 1.2 } },
  { id: 'mono', label: 'Mono', effects: ['e_saturation:-100'], preview: { grayscale: 1 } },
  { id: 'warm', label: 'Warm', effects: ['e_saturation:15', 'e_gamma:10', 'e_brightness:4'], preview: { sepia: 0.3, saturate: 1.15 } },
  { id: 'cool', label: 'Cool', effects: ['e_saturation:-10', 'e_brightness:-3', 'e_contrast:8'], preview: { saturate: 0.9, hue: 12, contrast: 1.08 } },
  { id: 'vintage', label: 'Vintage', effects: ['e_saturation:-35', 'e_contrast:-10', 'e_gamma:15', 'e_noise:15', 'e_vignette:40'], preview: { sepia: 0.45, contrast: 0.9, saturate: 0.7 } },
  { id: 'dream', label: 'Dream', effects: ['e_brightness:10', 'e_contrast:-15', 'e_saturation:20'], preview: { brightness: 1.1, contrast: 0.85, saturate: 1.2 } },
  { id: 'noir', label: 'Noir', effects: ['e_saturation:-100', 'e_contrast:40', 'e_vignette:50'], preview: { grayscale: 1, contrast: 1.4 } },
  { id: 'pop', label: 'Pop', effects: ['e_saturation:70', 'e_contrast:25', 'e_brightness:5'], preview: { saturate: 1.7, contrast: 1.25, brightness: 1.05 } },
];

export const TEXT_STYLES: Record<TextStyleId, { label: string; font: string; weight: string; stroke: boolean; preview: { fontFamily?: string; fontWeight: '400' | '700' | '900'; italic?: boolean } }> = {
  classic: { label: 'Classic', font: 'Roboto', weight: 'bold', stroke: false, preview: { fontWeight: '700' } },
  bold: { label: 'Bold', font: 'Anton', weight: 'normal', stroke: true, preview: { fontWeight: '900' } },
  comic: { label: 'Comic', font: 'Bangers', weight: 'normal', stroke: true, preview: { fontWeight: '900', italic: true } },
  script: { label: 'Script', font: 'Pacifico', weight: 'normal', stroke: false, preview: { fontWeight: '400', italic: true } },
  typewriter: { label: 'Typewriter', font: 'Courier New', weight: 'bold', stroke: false, preview: { fontFamily: 'monospace', fontWeight: '700' } },
};
export const TEXT_COLORS = ['#ffffff', '#ffd76a', '#ff5c5c', '#5ce1e6', '#7cff6b', '#ff7ad9', '#111111'];
const TEXT_PX = { s: 0.045, m: 0.065, l: 0.09 } as const;

const round = (n: number) => Math.round(n * 1000) / 1000;
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Number.isFinite(n) ? n : lo));
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function newProject(id: string): VideoProject {
  return { id, clips: [], texts: [], music: null, aspect: '9:16', fit: 'fill', filter: 'original', adjust: { brightness: 0, contrast: 0, saturation: 0, vignette: false }, cover: 0, caption: '', editingApp: null, updatedAt: new Date().toISOString() };
}
export function clipFrom(source: ClipSource): ProjectClip {
  const duration = source.duration && source.duration > 0 ? source.duration : 0;
  return { id: uid(), source, start: 0, end: duration, speed: 1, volume: 100, reverse: false, fadeIn: false, fadeOut: false };
}

/** Seconds a clip lasts once its speed is applied. */
export function pieceLength(clip: Pick<ProjectClip, 'start' | 'end' | 'speed'>) {
  return Math.max(0, (clip.end - clip.start) / (clip.speed || 1));
}
export function projectLength(project: Pick<VideoProject, 'clips'>) {
  return round(project.clips.reduce((n, c) => n + pieceLength(c), 0));
}
/** Where each clip begins on the finished timeline. */
export function clipOffsets(project: Pick<VideoProject, 'clips'>) {
  const out: number[] = [];
  let t = 0;
  for (const c of project.clips) { out.push(round(t)); t += pieceLength(c); }
  return out;
}
/** The clip under a point on the finished timeline, and the matching second of its source file. */
export function locate(project: Pick<VideoProject, 'clips'>, time: number) {
  const offsets = clipOffsets(project);
  for (let i = 0; i < project.clips.length; i++) {
    const clip = project.clips[i]!, from = offsets[i]!, len = pieceLength(clip);
    if (time < from + len || i === project.clips.length - 1) {
      const into = clamp(time - from, 0, len) * clip.speed;
      const sourceTime = clip.reverse ? clip.end - into : clip.start + into;
      return { index: i, clip, from, local: clamp(time - from, 0, len), sourceTime: round(clamp(sourceTime, clip.start, clip.end)) };
    }
  }
  return null;
}

/** Splits the clip under `time` in two. Too close to an edge, nothing changes. */
export function splitAt(project: VideoProject, time: number): VideoProject {
  const at = locate(project, time);
  if (!at || project.clips.length >= MAX_PROJECT_CLIPS) return project;
  const { clip, index, local } = at, cut = clip.reverse ? clip.end - local * clip.speed : clip.start + local * clip.speed;
  if (cut - clip.start < MIN_PIECE_SECONDS || clip.end - cut < MIN_PIECE_SECONDS) return project;
  const first = { ...clip, end: round(cut), fadeOut: false }, second = { ...clip, id: uid(), start: round(cut), fadeIn: false };
  const pair = clip.reverse ? [{ ...second, fadeIn: clip.fadeIn, fadeOut: false }, { ...first, fadeOut: clip.fadeOut, fadeIn: false }] : [first, second];
  return { ...project, clips: [...project.clips.slice(0, index), ...pair, ...project.clips.slice(index + 1)] };
}
export function trimClip(clip: ProjectClip, start: number, end: number): ProjectClip {
  const duration = clip.source.duration ?? clip.end;
  const s = clamp(start, 0, Math.max(0, duration - MIN_PIECE_SECONDS));
  const e = clamp(end, s + MIN_PIECE_SECONDS, duration);
  return { ...clip, start: round(s), end: round(e) };
}
export function moveClip(project: VideoProject, from: number, to: number): VideoProject {
  if (from === to || from < 0 || to < 0 || from >= project.clips.length || to >= project.clips.length) return project;
  const clips = [...project.clips], [moved] = clips.splice(from, 1);
  clips.splice(to, 0, moved!);
  return { ...project, clips };
}
export function duplicateClip(project: VideoProject, index: number): VideoProject {
  const clip = project.clips[index];
  if (!clip || project.clips.length >= MAX_PROJECT_CLIPS) return project;
  return { ...project, clips: [...project.clips.slice(0, index + 1), { ...clip, id: uid() }, ...project.clips.slice(index + 1)] };
}
export function removeClip(project: VideoProject, index: number): VideoProject {
  return { ...project, clips: project.clips.filter((_, i) => i !== index) };
}
export function nearestSpeed(speed: number) {
  return SPEEDS.reduce((best, s) => (Math.abs(s - speed) < Math.abs(best - speed) ? s : best), 1);
}
export function addText(project: VideoProject, at: number, text = 'Tap to edit'): { project: VideoProject; id: string } {
  const total = projectLength(project), start = clamp(at, 0, Math.max(0, total - MIN_PIECE_SECONDS));
  const layer: TextLayer = { id: uid(), text, start: round(start), end: round(Math.min(total || start + 3, start + 3)), position: 'middle', style: 'bold', color: '#ffffff', size: 'm', background: false };
  return { project: { ...project, texts: [...project.texts, layer].slice(0, MAX_TEXTS) }, id: layer.id };
}
/** Texts showing at a moment on the finished timeline. */
export function textsAt(project: Pick<VideoProject, 'texts'>, time: number) {
  return project.texts.filter(t => time >= t.start && time < t.end);
}

/** Why the project can't be exported yet, or null when it can. */
export function projectProblem(project: VideoProject) {
  if (project.clips.length === 0) return 'Add a clip to start.';
  if (project.clips.length > MAX_PROJECT_CLIPS) return `Use up to ${MAX_PROJECT_CLIPS} clips.`;
  const total = projectLength(project);
  if (total < 1) return 'Make the video at least a second long.';
  if (total > MAX_PROJECT_SECONDS) return `Keep it under ${MAX_PROJECT_SECONDS / 60} minutes (it’s ${Math.ceil(total)}s now).`;
  if (project.clips.some(c => pieceLength(c) < MIN_PIECE_SECONDS / 2)) return 'One of the clips is too short. Trim it a little longer.';
  if (project.texts.some(t => !t.text.trim())) return 'One of your texts is empty.';
  return null;
}

/** Keeps text, cover and music inside the video after an edit changes its length. */
export function settle(project: VideoProject): VideoProject {
  const total = projectLength(project);
  const texts = project.texts
    .filter(t => t.start < total - MIN_PIECE_SECONDS / 2)
    .map(t => ({ ...t, start: round(clamp(t.start, 0, Math.max(0, total - MIN_PIECE_SECONDS))), end: round(clamp(t.end, 0, total)) }))
    .filter(t => t.end - t.start >= MIN_PIECE_SECONDS / 2);
  return { ...project, texts, cover: round(clamp(project.cover, 0, Math.max(0, total - 0.05))), updatedAt: new Date().toISOString() };
}

/* ------------------------------------------------------------ Cloudinary */

export function outputSize(aspect: ProjectAspect) {
  return aspect === '1:1' ? { w: 1080, h: 1080 } : aspect === '16:9' ? { w: 1920, h: 1080 } : { w: 1080, h: 1920 };
}
/** e_accelerate takes a percentage change: -50 is half speed, 100 is double. */
export function accelerate(speed: number) { return Math.round(clamp((speed - 1) * 100, -50, 100)); }
/** e_volume takes a change in percent (-100 silent … 100 double); "mute" drops the track. */
export function volumeEffect(volume: number) {
  const v = Math.round(clamp(volume, 0, 200));
  return v === 0 ? 'e_volume:mute' : v === 100 ? '' : `e_volume:${v - 100}`;
}
/** Cloudinary text needs commas and slashes double-encoded. */
export function cloudinaryText(text: string) {
  return encodeURIComponent(text).replace(/%2C/g, '%252C').replace(/%2F/g, '%252F');
}
const layerId = (publicId: string) => publicId.replace(/\//g, ':');
/** The public_id inside one of our Cloudinary delivery URLs (after the version), without its
 * extension. Sound URLs often carry transformations (f_mp3/…) before the version. */
export function publicIdOf(url: string, cloudName: string) {
  let value: URL;
  try { value = new URL(url); } catch { throw Error('This sound can’t be added to a video.'); }
  const prefix = `/${cloudName}/video/upload/`;
  if (value.protocol !== 'https:' || value.hostname !== 'res.cloudinary.com' || !value.pathname.startsWith(prefix) || value.search || value.hash) throw Error('This sound can’t be added to a video.');
  const match = /(?:^|\/)v\d+\/(.+)$/.exec(decodeURIComponent(value.pathname.slice(prefix.length)));
  const id = match?.[1]?.replace(/\.[^/.]+$/, '');
  if (!id || id.split('/').includes('..') || !/^[\w\-/.]+$/.test(id)) throw Error('This sound can’t be added to a video.');
  return id;
}

function fitComponent(fit: ProjectFit, size: { w: number; h: number }) {
  return fit === 'fill' ? `c_fill,w_${size.w},h_${size.h},g_auto` : fit === 'blur' ? `c_pad,w_${size.w},h_${size.h},b_blurred:400:15` : `c_pad,w_${size.w},h_${size.h},b_black`;
}
function clipComponents(clip: ProjectClip, project: VideoProject, size: { w: number; h: number }) {
  const parts = [fitComponent(project.fit, size)];
  if (clip.reverse) parts.push('e_reverse');
  if (clip.speed !== 1) parts.push(`e_accelerate:${accelerate(clip.speed)}`);
  const volume = volumeEffect(clip.volume);
  if (volume) parts.push(volume);
  if (clip.fadeIn) parts.push('e_fade:400');
  if (clip.fadeOut) parts.push('e_fade:-400');
  return parts;
}
export function lookEffects(project: Pick<VideoProject, 'filter' | 'adjust'>) {
  const out = [...(FILTERS.find(f => f.id === project.filter)?.effects ?? [])];
  const a = project.adjust;
  if (a.brightness) out.push(`e_brightness:${Math.round(clamp(a.brightness, -99, 100))}`);
  if (a.contrast) out.push(`e_contrast:${Math.round(clamp(a.contrast, -100, 100))}`);
  if (a.saturation) out.push(`e_saturation:${Math.round(clamp(a.saturation, -100, 100))}`);
  if (a.vignette && !out.some(e => e.startsWith('e_vignette'))) out.push('e_vignette:40');
  return out;
}
function textComponents(t: TextLayer, size: { w: number; h: number }) {
  const style = TEXT_STYLES[t.style], px = Math.round(Math.min(size.w, size.h) * TEXT_PX[t.size] * (size.h > size.w ? 1.15 : 1));
  const font = `${style.font.replace(/ /g, '%20')}_${px}${style.weight === 'bold' ? '_bold' : ''}${style.stroke ? '_stroke' : ''}_center`;
  const color = `co_rgb:${t.color.replace('#', '').toLowerCase()}`;
  const extras = [color, `c_fit,w_${Math.round(size.w * 0.86)}`, ...(style.stroke ? [`bo_${Math.max(2, Math.round(px / 12))}px_solid_${t.color.toLowerCase() === '#111111' ? 'white' : 'black'}`] : []), ...(t.background ? ['b_rgb:000000a6'] : [])];
  const gravity = t.position === 'top' ? `g_north,y_${Math.round(size.h * 0.12)}` : t.position === 'bottom' ? `g_south,y_${Math.round(size.h * 0.16)}` : 'g_center';
  return [`l_text:${font}:${cloudinaryText(t.text.trim().slice(0, 120))},${extras.join(',')}`, `fl_layer_apply,${gravity},so_${round(t.start)},eo_${round(t.end)}`];
}

export interface Compiled { videoUrl: string; posterUrl: string; duration: number }

/** The whole project as one Cloudinary delivery URL (and a cover frame). Every clip must be uploaded. */
export function compileProject(project: VideoProject, cloudName: string): Compiled {
  const problem = projectProblem(project);
  if (problem) throw Error(problem);
  const uploads = project.clips.map(c => c.source.upload);
  if (uploads.some(u => !u)) throw Error('Upload every clip before exporting.');
  const size = outputSize(project.aspect);
  const [first, ...rest] = project.clips as [ProjectClip, ...ProjectClip[]];
  const base = cloudinaryParts(first.source.upload!.url, cloudName);
  const components: string[] = [`so_${round(first.start)},eo_${round(first.end)}`, ...clipComponents(first, project, size)];
  for (const clip of rest) {
    const upload = clip.source.upload as UploadedClip;
    components.push(`l_video:${layerId(upload.publicId)},so_${round(clip.start)},eo_${round(clip.end)},fl_splice`, ...clipComponents(clip, project, size), 'fl_layer_apply');
  }
  components.push(...lookEffects(project));
  for (const t of project.texts) components.push(...textComponents(t, size));
  const total = projectLength(project);
  if (project.music) {
    const pid = publicIdOf(project.music.url, cloudName);
    const vol = volumeEffect(project.music.volume);
    components.push(`l_audio:${layerId(pid)},so_${round(Math.max(0, project.music.offset))},du_${round(total)}`, ...(vol ? [vol] : []), 'fl_layer_apply,so_0');
  }
  components.push('q_auto:good,f_mp4');
  const videoUrl = `${base.origin}${components.join('/')}/${base.asset.replace(/\.[^/.]+$/, '.mp4')}`;

  const at = locate(project, project.cover) ?? locate(project, 0)!;
  const coverClip = at.clip, coverUpload = coverClip.source.upload!, cover = cloudinaryParts(coverUpload.url, cloudName);
  const posterParts = [`so_${at.sourceTime}`, fitComponent(project.fit, { w: Math.round(size.w * 2 / 3), h: Math.round(size.h * 2 / 3) }), ...lookEffects(project), 'q_auto,f_jpg'];
  const posterUrl = `${cover.origin}${posterParts.join('/')}/${cover.asset.replace(/\.[^/.]+$/, '.jpg')}`;
  return { videoUrl, posterUrl, duration: total };
}
