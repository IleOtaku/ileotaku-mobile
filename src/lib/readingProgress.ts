import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ReadingProgressEntry } from '@/shared/webTypes';
import { saveProgress } from './data';
import { firebase } from './firebase';
const key = (uid: string, workId: string) => `ileotaku:reading-place:v1:${uid}:${encodeURIComponent(workId)}`;
/** Keep local progress even when Firestore is offline; merge by timestamp across devices. */
export async function readingPlace(uid: string, workId: string, remote?: ReadingProgressEntry) {
  const raw = await AsyncStorage.getItem(key(uid, workId));
  if (!raw) return remote;
  try {
    const local = JSON.parse(raw) as ReadingProgressEntry;
    return Number.isFinite(local.paragraphIndex) && Date.parse(local.updatedAt) > Date.parse(remote?.updatedAt ?? '1970-01-01') ? local : remote;
  } catch { return remote; }
}
export async function saveReadingPlace(uid: string, workId: string, value: ReadingProgressEntry) {
  if (firebase().auth.currentUser?.uid !== uid) return;
  await AsyncStorage.setItem(key(uid, workId), JSON.stringify(value));
  // Network acknowledgement is deliberately separate from saving the reader's place locally.
  void saveProgress(uid, workId, value).catch(() => {});
}
export async function syncReadingPlaces(uid: string, remote: Record<string, ReadingProgressEntry> = {}) {
  const prefix = `ileotaku:reading-place:v1:${uid}:`;
  const keys = (await AsyncStorage.getAllKeys()).filter(value => value.startsWith(prefix));
  for (const name of keys) {
    if (firebase().auth.currentUser?.uid !== uid) return;
    const workId = decodeURIComponent(name.slice(prefix.length));
    const place = await readingPlace(uid, workId, remote[workId]);
    if (place && place.updatedAt !== remote[workId]?.updatedAt) await saveProgress(uid, workId, place);
  }
}
