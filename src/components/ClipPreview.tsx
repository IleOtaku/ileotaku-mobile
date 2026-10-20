import { useCallback, useEffect, useEffectEvent, useState } from 'react';
import { AppState, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView, type VideoThumbnail } from 'expo-video';
import Slider from '@react-native-community/slider';
import Ionicons from '@expo/vector-icons/Ionicons';
import { MotionPressable } from './Motion';
import { Label, type } from './ui';
import { clock, MIN_CLIP_SECONDS, normalizeEdits, type ClipEdits, type ClipSource } from '@/lib/studio';
import { useColors, fonts as f } from '@/lib/theme';

export function ClipPreview({ source, edits, onEdit, onMetadata, disabled }: { source: ClipSource; edits: ClipEdits; onEdit: (edits: ClipEdits) => void; onMetadata: (duration: number, width?: number, height?: number) => void; disabled: boolean }) {
  const c = useColors();

  const [playing, setPlaying] = useState(false), [duration, setDuration] = useState(source.duration ?? 0), [time, setTime] = useState(0), [error, setError] = useState('');
  const [thumbnails, setThumbnails] = useState<VideoThumbnail[]>([]), [frameWidth, setFrameWidth] = useState(300), [ready, setReady] = useState(false);
  const player = useVideoPlayer(source.uri, handle => { handle.muted = edits.muted; handle.timeUpdateEventInterval = 0.1; });
  const normalized = duration >= MIN_CLIP_SECONDS ? normalizeEdits(edits, duration) : edits;
  const onTime = useEffectEvent((current: number) => {
    setTime(current);
    if (player.playing && duration >= MIN_CLIP_SECONDS && (current >= normalized.end - 0.05 || current < normalized.start - 0.1)) player.currentTime = normalized.start;
  });
  const onReady = useEffectEvent((seconds: number, width?: number, height?: number) => {
    if (!Number.isFinite(seconds) || seconds < MIN_CLIP_SECONDS) { setError('This video is too short to edit. Choose another clip.'); return; }
    setDuration(seconds); setReady(true); setError(''); onMetadata(seconds, width, height);
  });
  useEffect(() => {
    const time = player.addListener('timeUpdate', event => onTime(event.currentTime));
    const ready = player.addListener('sourceLoad', event => { const size = event.availableVideoTracks[0]?.size; onReady(event.duration, size?.width, size?.height); });
    const status = player.addListener('statusChange', event => { if (event.status === 'error') setError('This video couldn’t play. Try an MP4 export from your editor.'); });
    const state = player.addListener('playingChange', event => setPlaying(event.isPlaying));
    let active = true;
    void Promise.resolve().then(() => { if (active && player.status === 'readyToPlay') onReady(player.duration, player.videoTrack?.size.width, player.videoTrack?.size.height); });
    return () => { active = false; time.remove(); ready.remove(); status.remove(); state.remove(); };
  }, [player]);
  useEffect(() => { player.muted = edits.muted; }, [player, edits.muted]);
  useEffect(() => { if (disabled) player.pause(); }, [player, disabled]);
  useEffect(() => {
    if (!ready || duration < MIN_CLIP_SECONDS) return;
    let active = true, frames: VideoThumbnail[] = [];
    void player.generateThumbnailsAsync(Array.from({ length: 5 }, (_, index) => duration * (index + 0.1) / 5), { maxWidth: 160, maxHeight: 200 }).then(result => {
      frames = result; if (active) setThumbnails(result); else result.forEach(frame => frame.release());
    }).catch(() => { /* Timeline controls still work on codecs without thumbnail support. */ });
    return () => { active = false; frames.forEach(frame => frame.release()); };
  }, [player, duration, ready]);
  useFocusEffect(useCallback(() => {
    const app = AppState.addEventListener('change', state => { if (state !== 'active') player.pause(); });
    return () => { app.remove(); player.pause(); };
  }, [player]));
  function seek(value: number) { player.pause(); player.currentTime = value; setTime(value); }
  const ratio = edits.aspect === 'original' ? (source.width && source.height ? source.width / source.height : 9 / 16) : edits.aspect === '1:1' ? 1 : edits.aspect === '16:9' ? 16 / 9 : 9 / 16;
  const height = Math.min(350, frameWidth / ratio), width = height * ratio;
  return <View style={{ gap: 18 }}>
    <View onLayout={event => setFrameWidth(event.nativeEvent.layout.width)} style={{ minHeight: 210, height: 350, alignItems: 'center', justifyContent: 'center', backgroundColor: '#050504', borderRadius: 24, overflow: 'hidden', borderWidth: 1, borderColor: c.border }}>
      <View style={{ height, width, maxWidth: '100%', overflow: 'hidden' }}><VideoView player={player} contentFit={edits.aspect === 'original' ? 'contain' : 'cover'} nativeControls={false} surfaceType="textureView" style={{ width: '100%', height: '100%' }} /></View>
      <View pointerEvents="none" style={{ position: 'absolute', left: 14, top: 14, backgroundColor: '#0c0a07cc', borderRadius: 8, padding: 8 }}><Label>YOUR CUT</Label></View>
      <MotionPressable accessibilityLabel={playing ? 'Pause preview' : 'Play preview'} disabled={disabled || !!error || !duration} onPress={() => { if (playing) player.pause(); else { if (player.currentTime < normalized.start || player.currentTime >= normalized.end) player.currentTime = normalized.start; player.play(); } }} style={{ position: 'absolute', bottom: 16, left: 16, backgroundColor: '#0c0a07dd', borderRadius: 24, padding: 13 }}><Ionicons name={playing ? 'pause' : 'play'} size={22} color={c.text} /></MotionPressable>
      <Text style={{ position: 'absolute', bottom: 24, right: 16, color: c.text, fontFamily: f.semibold, backgroundColor: '#0c0a07cc', padding: 6, borderRadius: 7 }}>{clock(Math.max(0, time - normalized.start))} / {clock(Math.max(0, normalized.end - normalized.start))}</Text>
      {!!error && <Text accessibilityRole="alert" style={[type.body, { color: c.danger, position: 'absolute', top: '40%', padding: 18, backgroundColor: '#0c0a07ee' }]}>{error}</Text>}
    </View>
    {duration >= MIN_CLIP_SECONDS && <>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Label>TRIM YOUR MOMENT</Label><Text style={type.small}>{clock(normalized.end - normalized.start)} selected</Text></View>
      <View style={{ height: 56, borderWidth: 2, borderColor: c.gold, borderRadius: 10, overflow: 'hidden', flexDirection: 'row', backgroundColor: c.raised }}>{thumbnails.length ? thumbnails.map((thumbnail, index) => <Image key={index} source={thumbnail} contentFit="cover" style={{ flex: 1, height: '100%' }} />) : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="film-outline" color={c.dim} size={26} /></View>}</View>
      <Timeline label="Clip start" value={normalized.start} min={0} max={normalized.end - MIN_CLIP_SECONDS} disabled={disabled} onChange={value => { const edit = normalizeEdits({ ...normalized, start: value }, duration); onEdit(edit); seek(edit.start); }} />
      <Timeline label="Clip end" value={normalized.end} min={normalized.start + MIN_CLIP_SECONDS} max={duration} disabled={disabled} onChange={value => { const edit = normalizeEdits({ ...normalized, end: value }, duration); onEdit(edit); seek(Math.max(edit.start, edit.end - 0.5)); }} />
      <Timeline label="Cover frame" value={normalized.cover} min={normalized.start} max={normalized.end - 0.001} disabled={disabled} onChange={value => { onEdit({ ...normalized, cover: value }); seek(value); }} />
      <Text style={type.small}>Drag a handle to trim. Pick the frame people will see before your clip plays.</Text>
    </>}
  </View>;
}

function Timeline({ label, value, min, max, disabled, onChange }: { label: string; value: number; min: number; max: number; disabled: boolean; onChange: (value: number) => void }) {
  const c = useColors();

  return <View style={{ gap: 2 }}><View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={[type.small, { color: c.text }]}>{label}</Text><Text style={type.small}>{clock(value)}</Text></View><Slider accessibilityLabel={label} minimumValue={min} maximumValue={Math.max(min + 0.001, max)} value={value} step={0.05} disabled={disabled} minimumTrackTintColor={c.gold} maximumTrackTintColor={c.border} thumbTintColor={c.goldLight} onSlidingComplete={onChange} style={{ height: 40, marginHorizontal: -2 }} /></View>;
}
