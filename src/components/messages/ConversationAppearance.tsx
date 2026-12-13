import { useEffect, useRef, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { deleteField, doc, updateDoc } from 'firebase/firestore';
import { firebase } from '@/lib/firebase';
import { useSession } from '@/providers/Session';
import { messageAppearance, bubbleAppearance } from '@/lib/dmAppearance';
import { BubblePicker } from './BubblePicker';
import { BubbleSurface } from './BubbleSurface';
import { MotionPressable } from '../Motion';
import { hasPlatinum } from '@/lib/accountPreferences';
import { readableError, safeMediaUrl } from '@/lib/policy';
import { uploadMessageAttachment } from '@/lib/messageMedia';
import { addUploadedWallpaper, clearConversationWallpaper, setConversationBubbleColor, setConversationBubbleStyle, setConversationWallpaper, setConversationWallpaperBlur, setUserDmPreference } from '@/lib/messages';
import type { Conversation } from '@/shared/webTypes';
import { Button, Label, type } from '../ui';
export function ConversationAppearance({ conversation: chat }: { conversation: Conversation }) {
  const { user, profile } = useSession();
  const [global, setGlobal] = useState(false), [busy, setBusy] = useState(false), [progress, setProgress] = useState(0);
  const lock = useRef(false), upload = useRef<AbortController | null>(null);
  useEffect(() => () => upload.current?.abort(), []);
  if (!user || !hasPlatinum(profile)) return null;
  const uid = user.uid;
  const selection = global ? { shape: profile?.dmPreferences?.bubbleStyle ?? 1, color: profile?.dmPreferences?.bubbleColor } : messageAppearance(chat, uid, profile, true);
  async function act(operation: () => Promise<unknown>) {
    if (lock.current) return;
    if (!hasPlatinum(profile) || firebase().auth.currentUser?.uid !== uid) { Alert.alert('Sign in with your Platinum account to change appearance.'); return; }
    lock.current = true; setBusy(true);
    try { await operation(); } catch (error) { if (!upload.current?.signal.aborted) Alert.alert('Appearance could not update', readableError(error)); }
    finally { lock.current = false; setBusy(false); upload.current = null; }
  }
  async function defaults() {
    await updateDoc(doc(firebase().db, 'conversations', chat.id), { [`participantColors.${uid}`]: deleteField() });
    await updateDoc(doc(firebase().db, 'conversations', chat.id), { [`participantBubbleStyles.${uid}`]: deleteField() });
  }
  async function pickWallpaper(video: boolean) {
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: [video ? 'videos' : 'images'], quality: 1, allowsEditing: false });
    const asset = picked.assets?.[0]; if (picked.canceled || !asset) return;
    if (video && (!asset.duration || asset.duration > 30000)) throw Error('Choose a wallpaper clip up to 30 seconds.');
    const controller = new AbortController(); upload.current = controller; setProgress(0);
    const media = await uploadMessageAttachment(uid, chat.id, { kind: video ? 'video' : 'image', uri: asset.uri, name: asset.fileName || (video ? 'wallpaper.mp4' : 'wallpaper.jpg'), mimeType: asset.mimeType || (video ? 'video/mp4' : 'image/jpeg') }, false, controller.signal, setProgress);
    controller.signal.throwIfAborted();
    if (firebase().auth.currentUser?.uid !== uid) throw Error('Your account changed. Reopen the conversation.');
    if (!media.mediaUrl) throw Error('The wallpaper upload was not confirmed.');
    await setConversationWallpaper(chat.id, { wallpaperType: video ? 'video' : 'image', wallpaperUrl: media.mediaUrl, wallpaperBlur: false, setBy: uid });
    await addUploadedWallpaper(uid, media.mediaUrl);
  }
  return <View style={{ gap: 16 }}>
    <Label>YOUR BUBBLES</Label><View style={{ flexDirection: 'row', gap: 8 }}><Button secondary={!global} title="Everywhere" disabled={busy} onPress={() => setGlobal(true)} /><Button secondary={global} title="This chat" disabled={busy} onPress={() => setGlobal(false)} /></View>
    <BubblePicker shape={selection.shape} color={selection.color} disabled={busy}
      onShape={value => { void act(async () => { if (global) { await setUserDmPreference(uid, 'bubbleStyle', value); await setUserDmPreference(uid, 'universalBubble', true); await updateDoc(doc(firebase().db, 'conversations', chat.id), { [`participantBubbleStyles.${uid}`]: deleteField() }); } else await setConversationBubbleStyle(chat.id, uid, value); }); }}
      onColor={value => { void act(async () => { if (global) { await setUserDmPreference(uid, 'bubbleColor', value); await setUserDmPreference(uid, 'universalBubble', true); await updateDoc(doc(firebase().db, 'conversations', chat.id), { [`participantColors.${uid}`]: deleteField() }); } else await setConversationBubbleColor(chat.id, uid, value); }); }} />
    <Button secondary title="Use my defaults in this chat" disabled={busy} onPress={() => { void act(defaults); }} />
    <Label>WALLPAPER</Label><Text style={type.small}>Everyone sees this conversation’s wallpaper. Moving wallpapers stay silent and respect reduced motion.</Text>
    <Button secondary title="Choose a photo or animated GIF" disabled={busy} onPress={() => { void act(() => pickWallpaper(false)); }} />
    <Button secondary title="Choose a video wallpaper" disabled={busy} onPress={() => { void act(() => pickWallpaper(true)); }} />
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{[{ label: 'Twilight', value: 'linear-gradient(135deg, #111225, #39244a)' }, { label: 'Aurora', value: 'linear-gradient(135deg, #102c32, #234b3b)' }, { label: 'Rose dusk', value: 'linear-gradient(135deg, #231321, #4b263b)' }].map(item => <MotionPressable key={item.label} disabled={busy} accessibilityLabel={`${item.label} wallpaper`} onPress={() => { void act(() => setConversationWallpaper(chat.id, { wallpaperType: 'gradient', wallpaperUrl: item.value, wallpaperBlur: false, setBy: uid })); }}><BubbleSurface color={item.value} style={{ minHeight: 56, justifyContent: 'center' }}><Text style={{ color: bubbleAppearance(1, item.value).ink }}>{item.label}</Text></BubbleSurface></MotionPressable>)}</View>
    {(profile?.uploadedWallpapers?.length || 0) > 0 && <><Label>YOUR SAVED WALLPAPERS</Label><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{profile?.uploadedWallpapers?.slice(-12).filter(url => !!safeMediaUrl(url)).map((url, index) => <Button key={url} secondary title={`Saved ${index + 1}`} disabled={busy} onPress={() => { void act(() => setConversationWallpaper(chat.id, { wallpaperType: /\/video\/upload\//.test(url) ? 'video' : 'image', wallpaperUrl: url, wallpaperBlur: false, setBy: uid })); }} />)}</View></>}
    {chat.wallpaperType === 'image' && <Button secondary title={chat.wallpaperBlur ? 'Sharpen wallpaper' : 'Blur wallpaper'} disabled={busy} onPress={() => { void act(() => setConversationWallpaperBlur(chat.id, !chat.wallpaperBlur)); }} />}
    {!!chat.wallpaperUrl && <Button secondary title="Reset wallpaper" disabled={busy} onPress={() => { void act(() => clearConversationWallpaper(chat.id)); }} />}
    {busy && <Text style={type.small}>Saving appearance{progress > 0 ? ` · ${progress}%` : '…'}</Text>}
  </View>;
}
