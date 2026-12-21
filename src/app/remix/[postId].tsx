import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { GestureDetector, usePanGesture, useTapGesture, useExclusiveGestures } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';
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
import { seekPlayer } from '@/lib/playerControl';
import { MAX_STITCH_CLIP, STITCH_LENGTHS, duetDelivery, remixAllowed, remixCaption, remixRecord, replyLimit, stitchDelivery, stitchFrames, stitchWindow, type RemixMode } from '@/lib/remix';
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

/** Plays a player while mounted and visible; a tap toggles play/pause. */
function Screen({ player, playing, onToggle, label }: { player: VideoPlayer; playing: boolean; onToggle: () => void; label: string }) {
  const c = useColors();
  return <Pressable accessibilityRole="button" accessibilityLabel={playing ? `Pause ${label}` : `Play ${label}`} onPress={onToggle} style={{ flex: 1, backgroundColor: '#000' }}>
    <VideoView player={player} contentFit="contain" nativeControls={false} surfaceType="textureView" style={StyleSheet.absoluteFill} />
    {!playing && <View pointerEvents="none" style={{ position: 'absolute', top: '50%', left: '50%', marginLeft: -26, marginTop: -26, width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0009' }}><Ionicons name="play" size={24} color={c.text} /></View>}
  </Pressable>;
}

function RemixEditor({ uid, post, mode }: { uid: string; post: Original; mode: RemixMode }) {
  const c = useColors();
  const stored = Number.isFinite(post.videoDuration) && (post.videoDuration ?? 0) > 0 ? post.videoDuration! : 0;
  const [measured, setMeasured] = useState(0);
  // Older posts don't store their length: read it from the video so the whole original can be used.
  const length = stored || measured;
  const [start, setStart] = useState(0), [clipLength, setClipLength] = useState<number>(MAX_STITCH_CLIP);
  const [reply, setReply] = useState<Reply | null>(null), [caption, setCaption] = useState(remixCaption(mode, post));
  const [phase, setPhase] = useState<'' | 'uploading' | 'publishing'>(''), [progress, setProgress] = useState(0);
  const [playing, setPlaying] = useState(true), [preview, setPreview] = useState(false), [stage, setStage] = useState<'original' | 'reply'>('original');
  const [stripWidth, setStripWidth] = useState(1);
  const uploaded = useRef<{ uri: string; clip: UploadedClip } | null>(null), task = useRef<AbortController | null>(null);
  const span = stitchWindow(start, clipLength, length || MAX_STITCH_CLIP), limit = replyLimit(mode, length);
  const spanRef = useRef(span), previewRef = useRef(preview), stageRef = useRef(stage);
  useEffect(() => { spanRef.current = span; previewRef.current = preview; stageRef.current = stage; });
  const player = useVideoPlayer(post.videoUrl, handle => { handle.loop = mode === 'duet'; handle.muted = false; handle.timeUpdateEventInterval = 0.1; });
  const replyPlayer = useVideoPlayer(reply?.uri ?? null, handle => { handle.loop = mode === 'duet'; handle.muted = false; });
  const frames = useMemo(() => { if (mode !== 'stitch' || !length) return []; try { return stitchFrames(post.videoUrl, cloudName, length); } catch { return []; } }, [mode, length, post.videoUrl]);
  useEffect(() => () => task.current?.abort(), []);

  useEffect(() => {
    const status = player.addListener('statusChange', event => { if (event.status === 'readyToPlay' && Number.isFinite(player.duration) && player.duration > 0) setMeasured(player.duration); });
    // Stitch loops only the chosen seconds; in the full preview it hands over to your part instead.
    const time = player.addListener('timeUpdate', event => {
      if (mode !== 'stitch') return;
      const { start: from, end } = spanRef.current;
      if (event.currentTime >= end - 0.05) {
        if (previewRef.current && stageRef.current === 'original') { player.pause(); setStage('reply'); return; }
        seekPlayer(player, from);
      } else if (event.currentTime < from - 0.3) seekPlayer(player, from);
    });
    // A window that runs to the very end of the original finishes here rather than in timeUpdate.
    const end = player.addListener('playToEnd', () => {
      if (mode !== 'stitch') return;
      if (previewRef.current && stageRef.current === 'original') { setStage('reply'); return; }
      seekPlayer(player, spanRef.current.start); player.play();
    });
    return () => { status.remove(); time.remove(); end.remove(); };
  }, [player, mode]);
  useEffect(() => {
    const ended = replyPlayer.addListener('playToEnd', () => { if (mode === 'stitch' && previewRef.current) { setStage('original'); seekPlayer(player, spanRef.current.start); } });
    return () => ended.remove();
  }, [replyPlayer, player, mode]);
  // Who plays: the original, your part, or (Duet preview) both side by side.
  useEffect(() => {
    const both = mode === 'duet' && preview;
    const original = playing && (mode === 'duet' ? true : stage === 'original');
    const mine = playing && !!reply && (both || (mode === 'stitch' && preview && stage === 'reply'));
    if (original) player.play(); else player.pause();
    if (mine) replyPlayer.play(); else replyPlayer.pause();
  }, [player, replyPlayer, playing, preview, stage, mode, reply]);

  function placeStart(next: number) {
    const value = stitchWindow(next, clipLength, length || MAX_STITCH_CLIP).start;
    setStart(value); setPreview(false); setStage('original');
    seekPlayer(player, value);
  }
  function chooseLength(n: number) {
    setClipLength(n); setPreview(false); setStage('original');
    const value = stitchWindow(start, n, length || MAX_STITCH_CLIP).start;
    setStart(value); seekPlayer(player, value);
  }
  function startPreview() {
    if (!reply) return;
    setPreview(true); setPlaying(true); setStage('original');
    seekPlayer(player, mode === 'stitch' ? span.start : 0);
    seekPlayer(replyPlayer, 0);
  }
  // Drag (or tap) along the filmstrip to move the window; the window centres on your finger.
  const startRef = useRef({ place: placeStart, width: stripWidth, length, clipLength });
  useEffect(() => { startRef.current = { place: placeStart, width: stripWidth, length, clipLength }; });
  const at = (x: number) => { const s = startRef.current; s.place((x / Math.max(1, s.width)) * (s.length || MAX_STITCH_CLIP) - s.clipLength / 2); };
  const drag = usePanGesture({ runOnJS: true, activeOffsetX: [-6, 6], failOffsetY: [-14, 14], onUpdate: event => at(event.x) });
  const tap = useTapGesture({ runOnJS: true, maxDistance: 10, onActivate: event => at(event.x) });
  const stripGesture = useExclusiveGestures(drag, tap);

  async function pick(camera: boolean) {
    try {
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['videos'], allowsEditing: false, videoMaxDuration: limit };
      if (camera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) { Alert.alert('Camera is off', 'Allow camera access in Settings to record your part.'); return; }
      }
      setPlaying(false);
      const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      const file = !result.canceled ? result.assets[0] : undefined;
      if (!file) return;
      const seconds = file.duration ? file.duration / 1000 : 0;
      if (seconds > limit + 0.5) { Alert.alert('That clip is too long', `Your part can be up to ${limit} seconds. Trim it, or record a shorter one.`); return; }
      uploaded.current = null;
      setReply({ uri: file.uri, name: file.fileName || file.uri.split('/').at(-1) || 'reply.mp4', size: file.fileSize ?? 0, mimeType: file.mimeType, duration: seconds });
      // Straight into the preview, so you see the finished video before posting.
      setPreview(true); setStage('original'); setPlaying(true);
      seekPlayer(player, mode === 'stitch' ? spanRef.current.start : 0);
    } catch (error) { Alert.alert('Couldn’t open the camera', readableError(error)); }
  }

  async function publish() {
    if (!reply || phase) return;
    const controller = new AbortController(); task.current = controller;
    setPlaying(false);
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

  const chip = (active: boolean) => ({ flex: 1, minHeight: 40, borderRadius: 999, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: active ? c.gold : c.raised, borderWidth: 1, borderColor: active ? c.gold : c.border });
  const total = length || MAX_STITCH_CLIP;
  const windowLeft = (span.start / total) * stripWidth, windowWidth = Math.max(18, (span.length / total) * stripWidth);
  const showingReply = mode === 'stitch' && preview && stage === 'reply' && !!reply;
  return <SafeAreaView edges={['left', 'right', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 18, gap: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 6 }}>
          <Label>{mode === 'duet' ? 'DUET' : 'STITCH'} WITH @{(post.handle || post.displayName || '').toUpperCase()}</Label>
          <Text style={type.small}>{mode === 'duet'
            ? `Record your part (up to ${limit}s). You’ll sit side by side with the original, which stays on the left.`
            : `Drag along the strip to choose up to ${MAX_STITCH_CLIP}s of the original. It plays first, then your part (up to ${limit}s).`}</Text>
        </View>

        <View style={{ height: 380, borderRadius: 18, overflow: 'hidden', backgroundColor: '#000', flexDirection: 'row' }}>
          {mode === 'duet' && preview && reply
            ? <><Screen player={player} playing={playing} onToggle={() => setPlaying(!playing)} label="the duet preview" /><View style={{ width: 2, backgroundColor: c.bg }} /><Screen key={reply.uri} player={replyPlayer} playing={playing} onToggle={() => setPlaying(!playing)} label="the duet preview" /></>
            : showingReply
              ? <Screen key={reply!.uri} player={replyPlayer} playing={playing} onToggle={() => setPlaying(!playing)} label="your part" />
              : <Screen player={player} playing={playing} onToggle={() => setPlaying(!playing)} label="the original" />}
          {preview && reply && <View pointerEvents="none" style={{ position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, backgroundColor: '#000b' }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.gold }} />
            <Text style={{ color: '#fff', fontFamily: f.semibold, fontSize: 11 }}>{mode === 'duet' ? 'Preview' : stage === 'original' ? `Preview · @${post.handle || post.displayName}` : 'Preview · You'}</Text>
          </View>}
        </View>

        {mode === 'stitch' && <View style={{ gap: 12, padding: 14, borderRadius: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={[type.small, { color: c.text, fontFamily: f.semibold }]}>{clock(span.start)} – {clock(span.end)}</Text>
            <Text style={type.small}>{length ? `of ${clock(length)}` : 'Loading length…'}</Text>
          </View>
          <GestureDetector gesture={stripGesture}>
            <View collapsable={false} accessible accessibilityRole="adjustable" accessibilityLabel={`Stitched part starts at ${clock(span.start)}`}
              accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
              onAccessibilityAction={event => placeStart(span.start + (event.nativeEvent.actionName === 'increment' ? 1 : -1))}
              onLayout={event => setStripWidth(event.nativeEvent.layout.width)}
              style={{ height: 64, borderRadius: 10, overflow: 'hidden', backgroundColor: c.raised, flexDirection: 'row' }}>
              {frames.map((uri, index) => <Image key={index} source={uri} contentFit="cover" style={{ flex: 1, height: '100%' }} />)}
              <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: windowLeft, backgroundColor: '#000a' }} />
              <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: windowLeft + windowWidth, right: 0, backgroundColor: '#000a' }} />
              <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: windowLeft, width: windowWidth, borderWidth: 3, borderColor: c.gold, borderRadius: 8 }} />
            </View>
          </GestureDetector>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {STITCH_LENGTHS.map(n => <Pressable key={n} accessibilityRole="button" accessibilityLabel={`Use ${n} seconds`} accessibilityState={{ selected: clipLength === n }} onPress={() => chooseLength(n)} style={chip(clipLength === n)}><Text style={{ fontFamily: f.title, fontSize: 12, color: clipLength === n ? c.bg : c.text }}>{n}s</Text></Pressable>)}
          </View>
        </View>}

        <View style={{ gap: 10 }}>
          <Text style={type.heading}>Your part</Text>
          {reply
            ? <View style={{ gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
                  <Ionicons name="videocam" size={22} color={c.gold} />
                  <Text style={[type.body, { flex: 1, color: c.text }]} numberOfLines={1}>{reply.duration ? `${clock(reply.duration)} clip ready` : 'Clip ready'}</Text>
                  <Pressable accessibilityRole="button" onPress={() => { setReply(null); setPreview(false); setStage('original'); uploaded.current = null; }} disabled={!!phase}><Text style={{ fontFamily: f.title, color: c.gold }}>Redo</Text></Pressable>
                </View>
                {!preview && <Button title={mode === 'duet' ? 'Preview the Duet' : 'Preview the Stitch'} secondary onPress={startPreview} />}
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
