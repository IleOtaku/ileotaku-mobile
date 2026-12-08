import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { AppState, Pressable, Text, View, type FilterFunction } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { FILTERS, TEXT_STYLES, clipOffsets, locate, projectLength, textsAt, type Adjust, type FilterId, type MusicLayer, type ProjectAspect, type ProjectClip, type TextLayer, type VideoProject } from '@/lib/videoProject';
import { fonts as f } from '@/lib/theme';

const RATIO: Record<ProjectAspect, number> = { '9:16': 9 / 16, '1:1': 1, '16:9': 16 / 9 };
const TEXT_PX = { s: 0.045, m: 0.065, l: 0.09 } as const;

/** The look as React Native filters: close to what Cloudinary renders, shown live on the preview. */
export function previewFilter(filter: FilterId, adjust: Adjust): FilterFunction[] {
  const p = FILTERS.find(x => x.id === filter)?.preview ?? {};
  const out: FilterFunction[] = [];
  const brightness = (p.brightness ?? 1) * (1 + adjust.brightness / 200), contrast = (p.contrast ?? 1) * (1 + adjust.contrast / 150), saturate = (p.saturate ?? 1) * (1 + adjust.saturation / 100);
  if (Math.abs(brightness - 1) > 0.005) out.push({ brightness });
  if (Math.abs(contrast - 1) > 0.005) out.push({ contrast });
  if (Math.abs(saturate - 1) > 0.005) out.push({ saturate: Math.max(0, saturate) });
  if (p.grayscale) out.push({ grayscale: p.grayscale });
  if (p.sepia) out.push({ sepia: p.sepia });
  if (p.hue) out.push({ hueRotate: `${p.hue}deg` });
  return out;
}

export function TextOverlay({ layer, frame, selected, onPress }: { layer: TextLayer; frame: { w: number; h: number }; selected?: boolean; onPress?: () => void }) {
  const style = TEXT_STYLES[layer.style], px = Math.round(Math.min(frame.w, frame.h) * TEXT_PX[layer.size] * (frame.h > frame.w ? 1.15 : 1));
  const dark = layer.color.toLowerCase() === '#111111';
  const where = layer.position === 'top' ? { top: frame.h * 0.12 } : layer.position === 'bottom' ? { bottom: frame.h * 0.16 } : { top: 0, bottom: 0, justifyContent: 'center' as const };
  return <View pointerEvents="box-none" style={[{ position: 'absolute', left: frame.w * 0.07, right: frame.w * 0.07, alignItems: 'center' }, where]}>
    <Pressable accessibilityRole="button" accessibilityLabel={`Text: ${layer.text}`} onPress={onPress} style={{ borderWidth: selected ? 1.5 : 0, borderColor: '#ffd76a', borderStyle: 'dashed', borderRadius: 6, padding: 2 }}>
      <Text style={{ color: layer.color, fontSize: px, lineHeight: px * 1.18, textAlign: 'center', fontFamily: style.preview.fontFamily ?? (style.preview.fontWeight === '400' ? f.body : f.title), fontWeight: style.preview.fontWeight, fontStyle: style.preview.italic ? 'italic' : 'normal',
        backgroundColor: layer.background ? '#000000a6' : undefined, paddingHorizontal: layer.background ? 8 : 0, borderRadius: 4,
        textShadowColor: style.stroke ? (dark ? '#fff' : '#000') : '#0009', textShadowRadius: style.stroke ? 3 : 6, textShadowOffset: { width: 0, height: style.stroke ? 0 : 1 } }}>{layer.text || ' '}</Text>
    </Pressable>
  </View>;
}

/** Loads a clip into the player (only when it's a different file) and sets its time, speed and level. */
async function cue(player: VideoPlayer, loaded: { current: string | null }, clip: ProjectClip, sourceTime: number) {
  if (loaded.current !== clip.source.uri) {
    loaded.current = clip.source.uri;
    try { await player.replaceAsync({ uri: clip.source.uri }); } catch { return false; }
  }
  player.currentTime = sourceTime;
  player.playbackRate = clip.speed;
  player.muted = clip.volume === 0;
  player.volume = Math.min(1, clip.volume / 100);
  return true;
}
function musicLevel(music: VideoPlayer, layer: MusicLayer) {
  music.volume = Math.min(1, layer.volume / 100);
  music.muted = layer.volume === 0;
}
function startMusic(music: VideoPlayer, layer: MusicLayer, at: number) {
  music.currentTime = layer.offset + at;
  musicLevel(music, layer);
  music.play();
}

/**
 * Plays the project clip by clip: the same player swaps sources at each cut, at each clip's speed
 * and volume, with the music track alongside. Speeds, volume, texts and the look are live;
 * reverse and fades show only in the export.
 */
export function EditorPreview({ project, time, playing, maxHeight, selectedText, onTime, onPlaying, onSelectText }: {
  project: VideoProject; time: number; playing: boolean; maxHeight: number; selectedText: string | null;
  onTime: (t: number) => void; onPlaying: (on: boolean) => void; onSelectText: (id: string) => void;
}) {
  const [width, setWidth] = useState(320), [failed, setFailed] = useState(false);
  const player = useVideoPlayer(null, p => { p.timeUpdateEventInterval = 0.05; p.loop = false; });
  const music = useVideoPlayer(project.music?.url ?? null, p => { p.loop = false; });
  const loaded = useRef<string | null>(null), index = useRef(0), seeking = useRef<Promise<unknown>>(Promise.resolve());
  const total = projectLength(project);

  const load = useCallback(async (i: number, sourceTime: number) => {
    const clip = project.clips[i];
    if (!clip) return true;
    index.current = i;
    return cue(player, loaded, clip, sourceTime);
  }, [player, project.clips]);

  // Scrubbing: show the frame under the playhead.
  useEffect(() => {
    if (playing) return;
    const at = locate(project, time);
    if (!at) return;
    seeking.current = seeking.current.then(() => load(at.index, at.sourceTime)).then(ok => setFailed(!ok));
  }, [load, playing, project, time]);

  // Play / pause, with the music in step.
  useEffect(() => {
    if (!playing) { player.pause(); music.pause(); return; }
    const start = time >= total - 0.05 ? 0 : time, at = locate(project, start);
    if (!at) { onPlaying(false); return; }
    let live = true;
    void load(at.index, at.clip.reverse ? at.clip.start : at.sourceTime).then(ok => {
      if (!live) return;
      setFailed(!ok);
      player.play();
      if (project.music) startMusic(music, project.music, start);
    });
    return () => { live = false; };
    // Starting playback reads the time once; ticks then drive `time` from the player.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  const tick = useEffectEvent((current: number) => {
    if (!playing) return;
    const i = index.current, clip = project.clips[i];
    if (!clip) return;
    const offsets = clipOffsets(project);
    if (current >= clip.end - 0.04) {
      const next = project.clips[i + 1];
      if (!next) { onTime(total); onPlaying(false); return; }
      void load(i + 1, next.start).then(() => player.play());
      return;
    }
    onTime(Math.min(total, offsets[i]! + Math.max(0, current - clip.start) / clip.speed));
  });
  useEffect(() => {
    const t = player.addListener('timeUpdate', e => tick(e.currentTime));
    const end = player.addListener('playToEnd', () => tick(Number.MAX_SAFE_INTEGER));
    const status = player.addListener('statusChange', e => { if (e.status === 'error') setFailed(true); });
    return () => { t.remove(); end.remove(); status.remove(); };
  }, [player]);
  useEffect(() => { if (project.music) musicLevel(music, project.music); }, [music, project.music]);
  useFocusEffect(useCallback(() => {
    const app = AppState.addEventListener('change', s => { if (s !== 'active') onPlaying(false); });
    return () => { app.remove(); player.pause(); music.pause(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player, music]));

  const ratio = RATIO[project.aspect], h = Math.min(maxHeight, width / ratio), w = h * ratio;
  const filter = previewFilter(project.filter, project.adjust), vignette = project.adjust.vignette || ['cinema', 'vintage', 'noir'].includes(project.filter);
  const current = locate(project, time)?.clip;
  return <View onLayout={e => setWidth(e.nativeEvent.layout.width)} style={{ height: maxHeight, alignItems: 'center', justifyContent: 'center' }}>
    <View style={{ width: w, height: h, backgroundColor: project.fit === 'blur' ? '#1b1712' : '#000', overflow: 'hidden', borderRadius: 6 }}>
      {project.clips.length ? <View style={{ flex: 1, filter }}>
        <VideoView player={player} nativeControls={false} surfaceType="textureView" contentFit={project.fit === 'fill' ? 'cover' : 'contain'} style={{ flex: 1 }} />
      </View> : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 }}><Ionicons name="film-outline" size={34} color="#ffffff55" /><Text style={{ color: '#ffffff88', fontFamily: f.body }}>Add a clip to begin</Text></View>}
      {vignette ? <>
        <LinearGradient pointerEvents="none" colors={['#000000aa', 'transparent', 'transparent', '#000000aa']} locations={[0, 0.22, 0.78, 1]} style={{ position: 'absolute', inset: 0 }} />
        <LinearGradient pointerEvents="none" colors={['#00000088', 'transparent', 'transparent', '#00000088']} locations={[0, 0.2, 0.8, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: 'absolute', inset: 0 }} />
      </> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={playing ? 'Pause' : 'Play'} disabled={!project.clips.length} onPress={() => onPlaying(!playing)} style={{ position: 'absolute', inset: 0 }} />
      {textsAt(project, time).map(t => <TextOverlay key={t.id} layer={t} frame={{ w, h }} selected={t.id === selectedText} onPress={() => onSelectText(t.id)} />)}
      {!playing && project.clips.length ? <View pointerEvents="none" style={{ position: 'absolute', alignSelf: 'center', top: h / 2 - 26, width: 52, height: 52, borderRadius: 26, backgroundColor: '#0008', alignItems: 'center', justifyContent: 'center' }}><Ionicons name="play" size={26} color="#fff" /></View> : null}
      {current?.reverse && !playing ? <Text style={{ position: 'absolute', top: 8, left: 8, color: '#fff', fontSize: 10, fontFamily: f.semibold, backgroundColor: '#0009', paddingHorizontal: 6, paddingVertical: 3, borderRadius: 5 }}>REVERSES ON EXPORT</Text> : null}
      {failed ? <Text accessibilityRole="alert" style={{ position: 'absolute', bottom: 10, left: 10, right: 10, color: '#fff', textAlign: 'center', backgroundColor: '#a33c', padding: 6, borderRadius: 6, fontFamily: f.body, fontSize: 12 }}>This clip can’t preview here. It will still export.</Text> : null}
    </View>
  </View>;
}
