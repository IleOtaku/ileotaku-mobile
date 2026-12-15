import { File, UploadType } from 'expo-file-system';
import media from '../../config/media.public.json';
import { api } from './api';
import { signedUpload } from './uploadGrant';
import { safeMediaUrl } from './policy';
import type { DMMessage } from '@/shared/webTypes';
export interface MessageAttachment {
  uri: string;
  name: string;
  mimeType: string;
  kind: 'image' | 'video' | 'voice' | 'file';
  duration?: number;
  waveform?: number[];
  width?: number;
  height?: number;
}
interface Grant {
  cloud: string;
  apiKey: string;
  timestamp: string;
  signature: string;
  publicId: string;
  resourceType: 'image' | 'video';
  type: 'authenticated';
  maxBytes: number;
}
export async function uploadMessageAttachment(
  uid: string,
  conversationId: string,
  attachment: MessageAttachment,
  privateOnce: boolean,
  signal: AbortSignal,
  progress: (value: number) => void,
) {
  const file = new File(attachment.uri),
    size = file.size;
  const resourceType =
    attachment.kind === 'image'
      ? 'image'
      : attachment.kind === 'file'
        ? 'raw'
        : 'video';
  const maximum =
    attachment.kind === 'image'
      ? 15 * 1024 ** 2
      : attachment.kind === 'video'
        ? 75 * 1024 ** 2
        : 25 * 1024 ** 2;
  if (!file.exists || size <= 0)
    throw Error(attachment.kind === 'voice'
      ? 'This recording is missing or empty. Please record the voice note again.'
      : 'This file is missing or empty. Choose it again.');
  if (size > maximum)
    throw Error(`Choose a file under ${maximum / 1024 ** 2} MB.`);
  if (privateOnce && !['image', 'video', 'voice'].includes(attachment.kind))
    throw Error('View controls are available for photos, videos and voice notes.');
  const grant = privateOnce
    ? await api<Grant>('/api/dms/private-media/upload', {
        conversationId,
        resourceType,
      })
    : null;
  if (
    grant &&
    (grant.resourceType !== resourceType ||
      grant.type !== 'authenticated' ||
      size > grant.maxBytes ||
      !/^[\w-]+$/.test(grant.cloud))
  )
    throw Error('Private media permission was denied.');
  const folder =
    conversationId === 'stories'
      ? `stories/${uid}`
      : conversationId === 'avatars'
        ? `avatars/${uid}`
        : conversationId === 'feed'
          ? `feed/images/${uid}`
          : conversationId === 'covers'
            ? `covers/${uid}`
            : conversationId === 'stickers'
              ? `stickers/${uid}`
              : conversationId === 'comments'
                ? `feedComments/${uid}`
                : `dms/${conversationId}/${uid}`;
  const signed = grant
    ? null
    : await signedUpload(folder, resourceType, media.cloudName, signal);
  const parameters: Record<string, string> = grant
    ? {
        api_key: grant.apiKey,
        timestamp: String(grant.timestamp),
        signature: grant.signature,
        public_id: grant.publicId,
        type: 'authenticated',
        overwrite: 'false',
      }
    : signed!.parameters;
  const task = file.createUploadTask(
    `https://api.cloudinary.com/v1_1/${grant?.cloud ?? media.cloudName}/${resourceType}/upload`,
    {
      uploadType: UploadType.MULTIPART,
      fieldName: 'file',
      mimeType: attachment.mimeType,
      parameters,
      sessionType: 'foreground',
      signal,
      onProgress: (event) => {
        if (event.totalBytes > 0)
          progress(Math.round((event.bytesSent / event.totalBytes) * 100));
      },
    },
  );
  try {
    const response = await task.uploadAsync();
    const data = JSON.parse(response.body);
    if (response.status < 200 || response.status >= 300)
      throw Error(
        data.error?.message || 'Upload failed. Your draft is still here.',
      );
    if (grant) {
      if (
        data.public_id !== grant.publicId ||
        data.resource_type !== resourceType ||
        data.type !== 'authenticated' ||
        !data.format
      )
        throw Error('The private upload could not be confirmed.');
      return {
        mediaType: attachment.kind,
        mediaUrl: '',
        mediaDuration: attachment.duration || 0,
        mediaWaveform: attachment.waveform || [],
        privateMedia: [
          {
            publicId: grant.publicId,
            resourceType: grant.resourceType,
            format: String(data.format),
          },
        ],
        viewSettings: { mode: 'view_once', viewCount: 0 },
      } satisfies Partial<DMMessage>;
    }
    const url = safeMediaUrl(data.secure_url);
    if (
      !url ||
      new URL(url).hostname !== 'res.cloudinary.com' ||
      !new URL(url).pathname.startsWith(`/${media.cloudName}/`)
    )
      throw Error('The uploaded file could not be confirmed.');
    return {
      mediaType: attachment.kind,
      mediaUrl: url,
      mediaFileName: attachment.name,
      mediaSize: size,
      ...(attachment.duration ? { mediaDuration: attachment.duration } : {}),
      ...(attachment.waveform ? { mediaWaveform: attachment.waveform } : {}),
      ...(attachment.width ? { mediaWidth: attachment.width } : {}),
      ...(attachment.height ? { mediaHeight: attachment.height } : {}),
    } satisfies Partial<DMMessage>;
  } finally {
    task.release();
  }
}
export function openPrivateMessage(conversationId: string, messageId: string) {
  return api<{ urls: string[]; expiresInSeconds: number }>(
    '/api/dms/private-media/open',
    { conversationId, messageId },
  );
}

/** View-once text: stored where no client can read it, opened only through the view rule. */
export function storePrivateText(conversationId: string, messageId: string, text: string) {
  return api<{ success: true }>('/api/dms/private-text', { conversationId, messageId, text });
}
export function openPrivateText(conversationId: string, messageId: string) {
  return api<{ text: string; expiresAt?: string }>('/api/dms/private-text/open', { conversationId, messageId });
}
