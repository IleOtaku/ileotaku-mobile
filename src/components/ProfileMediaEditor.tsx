import { useEffect, useRef, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { doc, updateDoc } from 'firebase/firestore';
import { useSession } from '@/providers/Session';
import { firebase } from '@/lib/firebase';
import { uploadMessageAttachment } from '@/lib/messageMedia';
import { readableError } from '@/lib/policy';
import { api } from '@/lib/api';
import { Button, Label, type } from './ui';
import { coverStyles } from './ProfileCover';
export function ProfileMediaEditor() {
  const { user, profile } = useSession(), [busy, setBusy] = useState(false), [progress, setProgress] = useState(0);
  const task = useRef<AbortController | null>(null), lock = useRef(false);
  useEffect(() => () => task.current?.abort(), []);
  if (!user || !profile) return null;
  const uid = user.uid;
  async function act(work: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setBusy(true);
    try { await work(); } catch (e) { if (!task.current?.signal.aborted) Alert.alert('Couldn’t update your profile', readableError(e)); }
    finally { lock.current = false; setBusy(false); task.current = null; }
  }
  async function pick(cover: boolean) {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: cover ? [3, 1] : [1, 1], quality: .9 });
    const asset = result.assets?.[0]; if (result.canceled || !asset) return;
    const controller = new AbortController(); task.current = controller; setProgress(0);
    const media = await uploadMessageAttachment(uid, cover ? 'covers' : 'avatars', { uri: asset.uri, name: asset.fileName || 'profile.jpg', mimeType: asset.mimeType || 'image/jpeg', kind: 'image' }, false, controller.signal, setProgress);
    controller.signal.throwIfAborted();
    if (firebase().auth.currentUser?.uid !== uid) throw Error('Your account changed. Reopen your profile.');
    await updateDoc(doc(firebase().db, 'users', uid), { [cover ? 'coverPhotoURL' : 'photoURL']: media.mediaUrl });
    if (!cover) void api('/api/profile/propagate', {}).catch(() => {});
  }
  return <View style={{ gap: 12 }}><Label>YOUR PROFILE STYLE</Label><View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}><Button secondary title="Change profile photo" disabled={busy} onPress={() => { void act(() => pick(false)); }} /><Button secondary title="Upload cover photo" disabled={busy} onPress={() => { void act(() => pick(true)); }} /></View><View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{coverStyles.map(style => <Button key={style.id} secondary title={`${!profile.coverPhotoURL && (profile.coverStyle || 'default') === style.id ? '✓ ' : ''}${style.label}`} disabled={busy} onPress={() => { void act(async () => { if (firebase().auth.currentUser?.uid !== uid) throw Error('Sign in again.'); await updateDoc(doc(firebase().db, 'users', uid), { coverStyle: style.id, coverPhotoURL: null }); }); }} />)}</View>{busy && <Text style={type.small}>Saving{progress ? ` · ${progress}%` : '…'}</Text>}</View>;
}
