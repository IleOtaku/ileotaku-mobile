import { api } from './api';

export type UploadResource = 'image' | 'video' | 'raw';
interface Grant {
  cloud: string;
  apiKey: string;
  timestamp: string;
  signature: string;
  folder: string;
  uploadPreset?: string;
  allowedFormats?: string;
}

/**
 * Every upload is signed by the website (/api/cloudinary/sign): it checks the folder belongs to
 * the signed-in user (their uid, a series they own, a conversation they're in) and signs it, so
 * the app never needs an unsigned upload preset. Send `parameters` exactly as returned.
 */
export async function signedUpload(
  folder: string,
  resourceType: UploadResource,
  expectedCloud: string,
  signal?: AbortSignal,
): Promise<{ cloud: string; parameters: Record<string, string> }> {
  const grant = await api<Grant>(
    '/api/cloudinary/sign',
    { folder, resourceType },
    true,
    signal,
  );
  if (
    !grant ||
    grant.folder !== folder ||
    grant.cloud !== expectedCloud ||
    !/^[\w-]+$/.test(grant.cloud) ||
    typeof grant.signature !== 'string' ||
    !grant.signature ||
    typeof grant.apiKey !== 'string' ||
    !grant.apiKey
  )
    throw Error('Upload permission was denied. Try again.');
  const parameters: Record<string, string> = {
    api_key: grant.apiKey,
    timestamp: String(grant.timestamp),
    signature: grant.signature,
    folder,
  };
  if (grant.uploadPreset) parameters.upload_preset = grant.uploadPreset;
  if (grant.allowedFormats) parameters.allowed_formats = grant.allowedFormats;
  return { cloud: grant.cloud, parameters };
}
