import { cloudinaryParts, type UploadedClip } from './studio';
import { publicIdOf } from './videoProject';
import type { CreatorPost, RemixOf, UserProfile } from '@/shared/webTypes';

/** Duet / Stitch, matching the website's limits (components/feed/RemixStudio.tsx). The phone
 * records the reply with its own camera; Cloudinary composes the finished video, so nothing is
 * rendered on the device. */
export type RemixMode = 'duet' | 'stitch';
export const MAX_DUET_SECONDS = 60;
export const STITCH_LENGTHS = [1, 2, 3, 4, 5] as const;
export const MAX_STITCH_CLIP = 5;
export const MAX_STITCH_REPLY = 30;

/** Whether others may Duet or Stitch this creator's videos (unset follows "Prevent downloads"). */
export function remixAllowed(author: Pick<UserProfile, 'disableDownloads' | 'creatorSettings'> | null | undefined): boolean {
  if (!author) return false;
  return author.creatorSettings?.allowRemix ?? author.disableDownloads !== true;
}

/** How long the reply recording may be. */
export function replyLimit(mode: RemixMode, originalSeconds: number) {
  const original = Number.isFinite(originalSeconds) && originalSeconds > 0 ? originalSeconds : MAX_DUET_SECONDS;
  return mode === 'duet' ? Math.max(1, Math.floor(Math.min(MAX_DUET_SECONDS, original))) : MAX_STITCH_REPLY;
}

/** The stitched part of the original: [start, start + length], kept inside the video. */
export function stitchWindow(start: number, length: number, originalSeconds: number) {
  const total = Number.isFinite(originalSeconds) && originalSeconds > 0 ? originalSeconds : MAX_STITCH_CLIP;
  const len = Math.min(MAX_STITCH_CLIP, Math.max(1, Number.isFinite(length) ? length : MAX_STITCH_CLIP), total);
  const from = Math.min(Math.max(0, Number.isFinite(start) ? start : 0), Math.max(0, total - len));
  return { start: round(from), end: round(from + len), length: round(len) };
}

export function remixRecord(mode: RemixMode, post: Pick<CreatorPost, 'id' | 'uid' | 'handle'>): RemixOf {
  return { type: mode, postId: post.id, uid: post.uid, handle: post.handle ?? null };
}
export function remixCaption(mode: RemixMode, post: Pick<CreatorPost, 'handle' | 'displayName'>) {
  return `${mode === 'duet' ? 'Duet' : 'Stitch'} with @${post.handle || post.displayName} `;
}

const round = (n: number) => Math.round(n * 1000) / 1000;
const layerId = (publicId: string) => publicId.replace(/\//g, ':');

/** Duet: the original on the left, the reply on the right, each a 9:16 half of a 1080×960
 * frame, as long as the reply. Both sounds play. */
export function duetDelivery(originalUrl: string, reply: UploadedClip, cloudName: string) {
  const original = publicIdOf(originalUrl, cloudName), base = cloudinaryParts(reply.url, cloudName);
  const seconds = round(Math.min(reply.duration, MAX_DUET_SECONDS));
  const parts = [
    `so_0,eo_${seconds}`,
    'c_fill,w_540,h_960,g_auto',
    'c_pad,w_1080,h_960,g_east,b_black',
    `l_video:${layerId(original)},so_0,eo_${seconds},c_fill,w_540,h_960,g_auto`,
    'fl_layer_apply,g_west',
  ];
  const asset = base.asset.replace(/\.[^/.]+$/, '');
  return {
    videoUrl: `${base.origin}${parts.join('/')}/q_auto:good,f_mp4/${asset}.mp4`,
    posterUrl: `${base.origin}so_0/c_fill,w_720,h_640,g_auto/q_auto,f_jpg/${asset}.jpg`,
    duration: seconds,
  };
}

/** Stitch: a clip of the original (at most 5 s) plays first, then the reply. 1080×1920. */
export function stitchDelivery(originalUrl: string, window: { start: number; end: number }, reply: UploadedClip, cloudName: string) {
  const original = publicIdOf(originalUrl, cloudName), base = cloudinaryParts(originalUrl, cloudName);
  cloudinaryParts(reply.url, cloudName);
  const replySeconds = round(Math.min(reply.duration, MAX_STITCH_REPLY));
  const fill = 'c_fill,w_1080,h_1920,g_auto';
  const parts = [
    `so_${round(window.start)},eo_${round(window.end)}`, fill,
    `l_video:${layerId(reply.publicId)},so_0,eo_${replySeconds},fl_splice`, fill, 'fl_layer_apply',
  ];
  const origin = base.origin;
  return {
    videoUrl: `${origin}${parts.join('/')}/q_auto:good,f_mp4/${original}.mp4`,
    posterUrl: `${origin}so_${round(window.start)}/c_fill,w_720,h_1280,g_auto/q_auto,f_jpg/${original}.jpg`,
    duration: round(window.end - window.start + replySeconds),
  };
}
