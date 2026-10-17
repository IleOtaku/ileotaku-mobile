import { Directory, File, Paths, UploadType } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import publicMedia from '../../config/media.public.json';
import { clipDelivery, cloudinaryParts, validDraftId, validateClip, type ClipSource, type ClipEdits, type UploadedClip } from './studio';
export const cloudName = process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME || publicMedia.cloudName;
const preset = process.env.EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET || publicMedia.uploadPreset;
export async function uploadClip(uid: string, source: ClipSource, signal: AbortSignal, progress: (percent: number) => void): Promise<UploadedClip> {
  if (!uid || !/^[\w-]+$/.test(cloudName) || !preset) throw Error('Media uploads aren’t configured.');
  const file = new File(source.uri);
  const mimeType = validateClip(source.name, source.mimeType, file.size);
  const task = file.createUploadTask(`https://api.cloudinary.com/v1_1/${cloudName}/video/upload`, { uploadType: UploadType.MULTIPART, fieldName: 'file', mimeType, parameters: { upload_preset: preset, folder: `feed/videos/${uid}` }, sessionType: 'foreground', signal, onProgress: ({ bytesSent, totalBytes }) => { if (totalBytes > 0) progress(Math.min(100, Math.round(bytesSent / totalBytes * 100))); } });
  try {
    const response = await task.uploadAsync();
    let data;
    try { data = JSON.parse(response.body); } catch { throw Error('The media service couldn’t respond. Try again in a moment.'); }
    if (response.status < 200 || response.status >= 300 || !data.secure_url) throw Error(data.error?.message || 'Your clip couldn’t upload. Try again.');
    cloudinaryParts(data.secure_url, cloudName);
    if (data.resource_type !== 'video' || !Number.isFinite(data.duration) || data.duration < 0.25 || !Number.isFinite(data.width) || !Number.isFinite(data.height) || data.width <= 0 || data.height <= 0 || !Number.isFinite(data.bytes) || data.bytes <= 0 || typeof data.public_id !== 'string' || !data.public_id) throw Error('The uploaded file did not contain a playable video.');
    return { url: data.secure_url, publicId: data.public_id, duration: data.duration, width: data.width, height: data.height, bytes: data.bytes };
  } finally { task.release(); }
}
export async function renderClip(uid: string, id: string, upload: UploadedClip, edits: ClipEdits, signal: AbortSignal, progress: (percent: number) => void) {
  if (!uid || !validDraftId(id)) throw Error('This draft cannot be rendered.');
  const delivery = clipDelivery(upload, edits, cloudName);
  const directory = new Directory(Paths.cache, 'rendered-clips', encodeURIComponent(uid));
  directory.create({ intermediates: true, idempotent: true });
  const destination = new File(directory, `${id}-${Date.now()}.mp4`);
  const task = File.createDownloadTask(delivery.videoUrl, destination, { sessionType: 'foreground', signal, onProgress: ({ bytesWritten, totalBytes }) => { if (totalBytes > 0) progress(Math.min(100, Math.round(bytesWritten / totalBytes * 100))); } });
  try {
    const output = await task.downloadAsync();
    if (!output || !output.exists || output.size <= 0) throw Error('The finished clip couldn’t download. Try again.');
    return { ...delivery, uri: output.uri };
  } catch (error) { if (destination.exists) destination.delete(); throw error; }
  finally { task.release(); }
}
export async function shareFinishedClip(uri: string) {
  if (!(await Sharing.isAvailableAsync())) throw Error('Sharing is not available on this device.');
  await Sharing.shareAsync(uri, { mimeType: 'video/mp4', UTI: 'public.mpeg-4', dialogTitle: 'Your IleOtaku clip' });
}
