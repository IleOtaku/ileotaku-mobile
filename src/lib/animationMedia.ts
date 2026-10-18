import { File, UploadType } from 'expo-file-system';
import publicMedia from '../../config/media.public.json';
import { cloudinaryParts } from './studio';
import { assertAnimationAccount } from './animation';
import { animationIdIsSafe } from '@/shared/animationTypes';

const cloud =
  process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME || publicMedia.cloudName;
const preset =
  process.env.EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET || publicMedia.uploadPreset;
export type AnimationSource = {
  uri: string;
  name: string;
  mimeType: string;
  size?: number;
};
export type AnimationUpload = {
  videoUrl: string;
  publicId: string;
  durationSeconds: number;
};
export function validateAnimationVideo(
  name: string,
  mimeType: string,
  bytes: number,
) {
  const allowed: Record<string, string> = {
    mp4: 'video/mp4',
    webm: 'video/webm',
    mov: 'video/quicktime',
  };
  const expected = allowed[name.split('.').pop()?.toLowerCase() ?? ''];
  if (
    !expected ||
    (mimeType &&
      mimeType !== 'application/octet-stream' &&
      mimeType !== expected)
  )
    throw Error('Choose an exported MP4, WebM or MOV video.');
  if (!Number.isFinite(bytes) || bytes <= 0 || bytes > 500 * 1024 * 1024)
    throw Error('Choose a readable video of 500 MB or less.');
  return expected;
}
export async function uploadAnimationEpisode(
  uid: string,
  seriesId: string,
  source: AnimationSource,
  signal: AbortSignal,
  progress: (value: number) => void,
): Promise<AnimationUpload> {
  assertAnimationAccount(uid);
  if (
    !animationIdIsSafe(uid) ||
    !animationIdIsSafe(seriesId) ||
    !/^[\w-]+$/.test(cloud) ||
    !preset
  )
    throw Error('Animation uploads are unavailable.');
  if (signal.aborted) throw Error('Upload cancelled.');
  const file = new File(source.uri);
  const mimeType = validateAnimationVideo(
    source.name,
    source.mimeType,
    file.size,
  );
  const folder = `animations/${uid}/${seriesId}`;
  const task = file.createUploadTask(
    `https://api.cloudinary.com/v1_1/${cloud}/video/upload`,
    {
      uploadType: UploadType.MULTIPART,
      fieldName: 'file',
      mimeType,
      sessionType: 'foreground',
      signal,
      parameters: { upload_preset: preset, folder },
      onProgress: ({ bytesSent, totalBytes }) => {
        if (!signal.aborted && totalBytes > 0)
          progress(Math.min(100, Math.round((bytesSent / totalBytes) * 100)));
      },
    },
  );
  try {
    const response = await task.uploadAsync();
    if (signal.aborted) throw Error('Upload cancelled.');
    assertAnimationAccount(uid);
    let data;
    try {
      data = JSON.parse(response.body);
    } catch {
      throw Error(
        'The video service returned an unreadable response. Try again.',
      );
    }
    if (response.status < 200 || response.status >= 300)
      throw Error(data.error?.message || 'The video could not upload.');
    cloudinaryParts(data.secure_url, cloud);
    if (
      data.resource_type !== 'video' ||
      typeof data.public_id !== 'string' ||
      !data.public_id.startsWith(folder + '/') ||
      !/^[A-Za-z0-9_\/-]{1,350}$/.test(data.public_id) ||
      !Number.isFinite(data.duration) ||
      data.duration <= 0 ||
      data.duration > 7200 ||
      !Number.isFinite(data.bytes) ||
      data.bytes < 1000 ||
      !Number.isFinite(data.width) ||
      data.width <= 0 ||
      !Number.isFinite(data.height) ||
      data.height <= 0
    )
      throw Error(
        'The upload did not return a valid episode. Use a playable video no longer than two hours.',
      );
    return {
      videoUrl: data.secure_url,
      publicId: data.public_id,
      durationSeconds: data.duration,
    };
  } finally {
    task.release();
  }
}
