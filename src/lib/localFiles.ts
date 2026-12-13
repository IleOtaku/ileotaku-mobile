import type { File } from 'expo-file-system';

/** Expo 58 copies asynchronously. Never hand a preview/uploader an unfinished copy. */
export async function copyReadyFile(source: File, destination: File) {
  if (!source.exists || source.size <= 0)
    throw Error('This file is missing or empty. Choose it again, or record a new voice note.');
  const size = source.size;
  if (source.uri === destination.uri) return destination;
  try {
    await source.copy(destination, { overwrite: true });
    if (!destination.exists || destination.size !== size)
      throw Error('The file could not be saved completely. Free some space and try again.');
    return destination;
  } catch (error) {
    try { if (destination.exists) destination.delete(); } catch { /* A partial copy is never handed off. */ }
    throw error;
  }
}
