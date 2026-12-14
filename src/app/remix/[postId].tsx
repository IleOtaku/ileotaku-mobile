import { useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useVideoPlayer, VideoView } from 'expo-video';
import Ionicons from '@expo/vector-icons/Ionicons';
import { doc, getDoc } from 'firebase/firestore';
import { firebase } from '@/lib/firebase';
import { useLoad } from '@/hooks/useLoad';
import { useSession } from '@/providers/Session';
import { cloudName, uploadClip } from '@/lib/clipMedia';
import { newClipDraft, publishVideo } from '@/lib/publishClip';
import { publicIdOf } from '@/lib/videoProject';
import { clock, type UploadedClip } from '@/lib/studio';
import { readableError } from '@/lib/policy';
import { MAX_STITCH_CLIP, STITCH_LENGTHS, duetDelivery, remixAllowed, remixCaption, remixRecord, replyLimit, stitchDelivery, stitchWindow, type RemixMode } from '@/lib/remix';
import { useColors, fonts as f } from '@/lib/theme';
import { Busy, Button, Field, Label, Notice, type } from '@/components/ui';
import type { CreatorPost, UserProfile } from '@/shared/webTypes';

type Original = CreatorPost & { videoUrl: string };

/** Duet / Stitch from the app: record (or choose) your part, and the finished video is composed
 * by the media service: side by side for a Duet, the original's clip first for a Stitch. */
export default function Remix() {
  const { postId, mode: rawMode } = useLocalSearchParams<{ postId: string; mode?: string }>();
  const mode: RemixMode = rawMode === 'stitch' ? 'stitch' : 'duet';
  const { user, loading } = useSession();
  const load = useLoad(async () => {
    if (!user || typeof postId !== 'string') return null;
    const { db } = firebase();
    const snap = await getDoc(doc(db, 'creatorFeed', postId));
    if (!snap.exists()) throw Error('This video is no longer available.');
    const post = { ...(snap.data() as CreatorPost), id: snap.id };
    if (post.mediaType !== 'video' || !post.videoUrl) throw Error('Only videos can be remixed.');
    try { publicIdOf(post.videoUrl, cloudName); } catch { throw Error('This video can’t be remixed from the app yet.'); }
    if (post.uid !== user.uid) {
      const author = await getDoc(doc(db, 'users', post.uid));
      if (!remixAllowed(author.exists() ? author.data() as UserProfile : null)) throw Error('This creator has turned off Duet and Stitch.');
    }
    return post as Original;
  }, `remix:${user?.uid ?? ''}:${String(postId)}:${mode}`);
  const title = mode === 'duet' ? 'Duet' : 'Stitch';

  let body;
  if (loading || load.loading) body = <Busy />;
  else if (!user) body = <Notice title={`Sign in to ${title.toLowerCase()}.`} action="Sign in" onAction={() => router.push('/auth')} />;
  else if (load.error) body = <Notice title={`Can’t ${title.toLowerCase()} this video`} detail={load.error} action="Go back" onAction={() => router.back()} />;
  else if (!load.data) body = <Notice title="This video is no longer available." action="Go back" onAction={() => router.back()} />;
  else body = <RemixEditor uid={user.uid} post={load.data} mode={mode} />;
  return <>
    <Stack.Screen options={{ title }} />
    {body}
  </>;
}

type Reply = { uri: string; name: string; size: number; mimeType?: string; duration: number };

function RemixEditor({ uid, post, mode }: { uid: string; post: Original; mode: RemixMode }) {
  const c = useColors();
  const length = Number.isFinite(post.videoDuration) && (post.videoDuration ?? 0) > 0 ? post.videoDuration! : 0;
  const [start, setStart] = useState(0), [clipLength, setClipLength] = useState<number>(MAX_STITCH_CLIP);
  const [reply, setReply] = useState<Reply | null>(null), [caption, setCaption] = useState(remixCaption(mode, post));
  const [phase, setPhase] = useState<'' | 'uploading' | 'publishing'>(''), [progress, setProgress] = useState(0);
  const uploaded = useRef<{ uri: string; clip: UploadedClip } | null>(null), task = useRef<AbortController | null>(null);
  const span = stitchWindow(start, clipLength, length || MAX_STITCH_CLIP), limit = replyLimit(mode, length);
  const player = useVideoPlayer(post.videoUrl, handle => { handle.loop = true; handle.muted = false; });
  useEffect(() => () => task.current?.abort(), []);
  function moveStart(by: number) {
    const next = stitchWindow(start + by, clipLength, length || MAX_STITCH_CLIP).start;
    setStart(next);
    player.seekBy(next - player.currentTime);
  }

  async function pick(camera: boolean) {
    try {
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['videos'], allowsEditing: false, videoMaxDuration: limit };
      if (camera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) { Alert.alert('Camera is off', 'Allow camera access in Settings to record your part.'); return; }
      }
      const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      const file = !result.canceled ? result.assets[0] : undefined;
      if (!file) return;
      const seconds = file.duration ? file.duration / 1000 : 0;
      if (seconds > limit + 0.5) { Alert.alert('That clip is too long', `Your part can be up to ${limit} seconds. Trim it, or record a shorter one.`); return; }
      setReply({ uri: file.uri, name: file.fileName || file.uri.split('/').at(-1) || 'reply.mp4', size: file.fileSize ?? 0, mimeType: file.mimeType, duration: seconds });
    } catch (error) { Alert.alert('Couldn’t open the camera', readableError(error)); }
  }

  async function publish() {
    if (!reply || phase) return;
    const controller = new AbortController(); task.current = controller;
    try {
      setPhase('uploading'); setProgress(0);
      const clip = uploaded.current?.uri === reply.uri ? uploaded.current.clip : await uploadClip(uid, { uri: reply.uri, name: reply.name, size: reply.size, mimeType: reply.mimeType ?? 'video/mp4' }, controller.signal, setProgress);
      uploaded.current = { uri: reply.uri, clip };
      setPhase('publishing');
      const delivery = mode === 'duet' ? duetDelivery(post.videoUrl, clip, cloudName) : stitchDelivery(post.videoUrl, span, clip, cloudName);
      await publishVideo(uid, { id: newClipDraft().id, caption, editingApp: null, delivery, remixOf: remixRecord(mode, post) });
      Alert.alert(mode === 'duet' ? 'Duet posted' : 'Stitch posted', 'It’s on your profile and in the feed.');
      router.replace('/(tabs)/feed');
    } catch (error) {
      if (!controller.signal.aborted) Alert.alert('Couldn’t post', readableError(error));
    } finally { setPhase(''); task.current = null; }
  }

  const chip = (active: boolean) => ({ flex: 1, paddingVertical: 9, borderRadius: 999, alignItems: 'center' as const, backgroundColor: active ? c.gold : c.raised, borderWidth: 1, borderColor: active ? c.gold : c.border });
  return <SafeAreaView edges={['left', 'right', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 18, gap: 18, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 6 }}>
          <Label>{mode === 'duet' ? 'DUET' : 'STITCH'} WITH @{(post.handle || post.displayName || '').toUpperCase()}</Label>
          <Text style={type.small}>{mode === 'duet'
            ? `Watch the original, then record your part (up to ${limit}s). We’ll put you side by side, original on the left.`
            : `Pick up to ${MAX_STITCH_CLIP}s of the original. It plays first, then your part (up to ${limit}s).`}</Text>
        </View>
        <View style={{ height: 300, borderRadius: 18, overflow: 'hidden', backgroundColor: '#000' }}>
          <VideoView player={player} contentFit="contain" nativeControls surfaceType="textureView" style={{ width: '100%', height: '100%' }} />
        </View>
        {mode === 'stitch' && <View style={{ gap: 12, padding: 14, borderRadius: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={[type.small, { color: c.text }]}>Clip starts at {clock(span.start)}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable accessibilityRole="button" accessibilityLabel="Start one second earlier" onPress={() => moveStart(-1)} style={chip(false)}><Ionicons name="play-back" size={16} color={c.text} /></Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Start one second later" onPress={() => moveStart(1)} style={chip(false)}><Ionicons name="play-forward" size={16} color={c.text} /></Pressable>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {STITCH_LENGTHS.map(n => <Pressable key={n} accessibilityRole="button" accessibilityState={{ selected: clipLength === n }} onPress={() => setClipLength(n)} style={chip(clipLength === n)}><Text style={{ fontFamily: f.title, fontSize: 12, color: clipLength === n ? c.bg : c.text }}>{n}s</Text></Pressable>)}
          </View>
          <Text style={type.small}>Using {clock(span.start)}–{clock(span.end)} of the original.</Text>
        </View>}
        <View style={{ gap: 10 }}>
          <Text style={type.heading}>Your part</Text>
          {reply
            ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
                <Ionicons name="videocam" size={22} color={c.gold} />
                <Text style={[type.body, { flex: 1, color: c.text }]} numberOfLines={1}>{reply.duration ? `${clock(reply.duration)} clip ready` : 'Clip ready'}</Text>
                <Pressable accessibilityRole="button" onPress={() => { setReply(null); uploaded.current = null; }} disabled={!!phase}><Text style={{ fontFamily: f.title, color: c.gold }}>Redo</Text></Pressable>
              </View>
            : <View style={{ gap: 10 }}>
                <Button title="Record with camera" onPress={() => { void pick(true); }} />
                <Button title="Choose a video" secondary onPress={() => { void pick(false); }} />
              </View>}
        </View>
        <Field label="Caption" value={caption} onChangeText={setCaption} maxLength={500} multiline style={{ minHeight: 80, textAlignVertical: 'top' }} />
        <Button title={phase === 'uploading' ? `Uploading ${progress}%` : phase === 'publishing' ? 'Posting…' : `Post ${mode === 'duet' ? 'Duet' : 'Stitch'}`} loading={!!phase} disabled={!reply} onPress={() => { void publish(); }} />
        <Text style={type.small}>The original creator is credited on your post.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}
