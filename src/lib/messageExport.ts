import { doc, getDoc } from 'firebase/firestore';
import { File, Paths } from 'expo-file-system';
import { Asset, requestPermissionsAsync } from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { firebase } from './firebase';
import { safeMediaUrl } from './policy';
import { messageVisible } from './messagePresentation';
import { voicePlaybackUrl } from './voiceMedia';
import type { DMMessage } from '@/shared/webTypes';

export function exportableMessage(message: DMMessage, uid: string, selectedUrl?: string) {
  if (!messageVisible(message, uid) || message.isDeleted || message.viewSettings || message.privateMedia?.length) return false;
  const urls = message.mediaUrls?.length ? message.mediaUrls : [message.mediaUrl];
  return !!message.mediaType && (selectedUrl ? urls.includes(selectedUrl) : urls.some(url => !!safeMediaUrl(url)));
}
/** Re-read before and after transfer; never export a stale protected/deleted message snapshot. */
export async function exportSharedMessage(message: DMMessage, uid: string, selectedUrl: string, gallery = false) {
  const { auth, db } = firebase(), ref = doc(db, 'conversations', message.conversationId, 'messages', message.id);
  async function current() {
    if (auth.currentUser?.uid !== uid) throw Error('Your account changed. Reopen the conversation.');
    const row = await getDoc(ref);
    const fresh = row.exists() ? { ...row.data(), id: row.id } as DMMessage : null;
    if (!fresh || !exportableMessage(fresh, uid, selectedUrl)) throw Error('This message is no longer available to save.');
    return fresh;
  }
  const fresh = await current(), url = safeMediaUrl(fresh.mediaType === 'voice' ? voicePlaybackUrl(selectedUrl) : selectedUrl);
  if (!url) throw Error('This media cannot be saved.');
  const fallback = fresh.mediaType === 'video' ? 'mp4' : fresh.mediaType === 'voice' ? 'm4a' : fresh.mediaType === 'gif' ? 'gif' : 'jpg';
  const extension = new URL(url).pathname.match(/\.([a-z0-9]{1,8})$/i)?.[1] ?? fallback;
  const name = (fresh.mediaFileName || `ileotaku-${message.id}.${extension}`).replace(/[^\w.()-]/g, '_').slice(-120);
  const file = new File(Paths.cache, `export-${Date.now()}-${name}`);
  try {
    await File.downloadFileAsync(url, file);
    await current();
    // This SDK uses its permission-free MediaStore factory from Android 11 onward.
    if (gallery && ['image', 'video', 'gif'].includes(fresh.mediaType || '') && (Platform.OS === 'ios' || (Platform.OS === 'android' && Number(Platform.Version) >= 30))) {
      if (Platform.OS === 'ios') {
        const permission = await requestPermissionsAsync(true, [fresh.mediaType === 'video' ? 'video' : 'photo']);
        if (!permission.granted) throw Error('Allow saving photos in your phone settings.');
      }
      await current();
      await Asset.create(file.uri);
      return 'gallery';
    } else {
      if (!(await Sharing.isAvailableAsync())) throw Error('File saving is unavailable on this device.');
      await current();
      await Sharing.shareAsync(file.uri, { dialogTitle: 'Save or share your file' });
      return 'share';
    }
  } finally { if (file.exists) file.delete(); }
}
