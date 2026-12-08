import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { GestureDetector, ScrollView, usePanGesture } from 'react-native-gesture-handler';
import { Image } from 'expo-image';
import { useVideoPlayer, type VideoThumbnail } from 'expo-video';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { pieceLength, projectLength, trimClip, type ProjectClip, type VideoProject } from '@/lib/videoProject';
import { clock } from '@/lib/studio';
import { useColors, fonts as f } from '@/lib/theme';

const TRACK = 58, HANDLE = 16;

/** A clip's filmstrip: frames across its trimmed range, made once per trim. */
function Filmstrip({ clip, width }: { clip: ProjectClip; width: number }) {
  const player = useVideoPlayer(clip.source.uri, p => { p.muted = true; });
  const [frames, setFrames] = useState<VideoThumbnail[]>([]);
  const count = Math.max(1, Math.min(10, Math.ceil(width / 46)));
  useEffect(() => {
    let live = true, made: VideoThumbnail[] = [];
    const timer = setTimeout(() => {
      const span = Math.max(0.1, clip.end - clip.start);
      void player.generateThumbnailsAsync(Array.from({ length: count }, (_, i) => clip.start + span * (i + 0.5) / count), { maxWidth: 120, maxHeight: 160 })
        .then(r => { made = r; if (live) setFrames(r); else r.forEach(x => x.release()); })
        .catch(() => { /* Some codecs give no thumbnails; the strip stays plain. */ });
    }, 250);
    return () => { live = false; clearTimeout(timer); made.forEach(x => x.release()); };
  }, [player, clip.start, clip.end, count]);
  return <View style={{ flex: 1, flexDirection: 'row', transform: clip.reverse ? [{ scaleX: -1 }] : undefined }}>
    {frames.length ? frames.map((fr, i) => <Image key={i} source={fr} contentFit="cover" style={{ flex: 1, height: '100%' }} />) : <View style={{ flex: 1, backgroundColor: '#2a241c' }} />}
  </View>;
}

function TrimHandle({ side, onMove, onDone }: { side: 'start' | 'end'; onMove: (dx: number) => void; onDone: () => void }) {
  const gesture = usePanGesture({
    runOnJS: true,
    activeOffsetX: [-3, 3],
    onActivate: () => { void Haptics.selectionAsync().catch(() => {}); },
    onUpdate: e => onMove(e.translationX),
    onDeactivate: () => onDone(),
  });
  return <GestureDetector gesture={gesture}>
    <View accessibilityLabel={side === 'start' ? 'Trim start' : 'Trim end'} hitSlop={{ left: 12, right: 12, top: 8, bottom: 8 }} style={{ position: 'absolute', top: 0, bottom: 0, [side === 'start' ? 'left' : 'right']: 0, width: HANDLE, backgroundColor: '#ffd76a', alignItems: 'center', justifyContent: 'center', borderTopLeftRadius: side === 'start' ? 8 : 0, borderBottomLeftRadius: side === 'start' ? 8 : 0, borderTopRightRadius: side === 'end' ? 8 : 0, borderBottomRightRadius: side === 'end' ? 8 : 0 }}>
      <View style={{ width: 3, height: 18, borderRadius: 2, backgroundColor: '#3b2a10' }} />
    </View>
  </GestureDetector>;
}

/**
 * CapCut-style timeline: the playhead stays in the middle and the tracks scroll under it.
 * Clips (filmstrips, trim handles on the selected one), then text and music tracks.
 */
export function Timeline({ project, time, playing, pps, selectedClip, selectedText, onScrub, onSelectClip, onSelectText, onMusic, onAddClip, onTrimLive, onTrimDone }: {
  project: VideoProject; time: number; playing: boolean; pps: number; selectedClip: number | null; selectedText: string | null;
  onScrub: (t: number) => void; onSelectClip: (i: number | null) => void; onSelectText: (id: string | null) => void; onMusic: () => void; onAddClip: () => void;
  onTrimLive: (index: number, clip: ProjectClip) => void; onTrimDone: () => void;
}) {
  const c = useColors();
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null), dragging = useRef(false), [width, setWidth] = useState(360);
  const grab = useRef<ProjectClip | null>(null);
  const total = projectLength(project), pad = width / 2;
  useEffect(() => {
    if (dragging.current) return;
    scroll.current?.scrollTo({ x: time * pps, animated: false });
  }, [time, pps, playing]);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!dragging.current) return;
    onScrub(Math.max(0, Math.min(total, e.nativeEvent.contentOffset.x / pps)));
  };
  const trim = (index: number, side: 'start' | 'end', dx: number) => {
    const clip = project.clips[index];
    if (!clip) return;
    if (!grab.current) grab.current = clip;
    const g = grab.current, delta = dx / pps * g.speed;
    onTrimLive(index, side === 'start' ? trimClip(g, g.start + delta, g.end) : trimClip(g, g.start, g.end + delta));
  };
  const ticks = Math.ceil(total) + 1, every = pps < 50 ? 2 : 1;
  return <View onLayout={e => setWidth(e.nativeEvent.layout.width)} style={{ height: TRACK + 112 }}>
    <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={false} scrollEventThrottle={16} onScroll={onScroll}
      onScrollBeginDrag={() => { dragging.current = true; }} onMomentumScrollEnd={() => { dragging.current = false; }}
      onScrollEndDrag={e => { if (Math.abs(e.nativeEvent.velocity?.x ?? 0) < 0.05) dragging.current = false; }}
      contentContainerStyle={{ paddingHorizontal: pad }}>
      <View style={{ gap: 6 }}>
        <View style={{ height: 16, flexDirection: 'row' }}>
          {Array.from({ length: ticks }, (_, s) => s % every === 0 ? <Text key={s} style={{ position: 'absolute', left: s * pps - 10, width: 20, textAlign: 'center', color: c.dim, fontSize: 9, fontFamily: f.body }}>{s < 60 ? `${s}s` : clock(s).replace(/\.\d$/, '')}</Text> : null)}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', height: TRACK }}>
          {project.clips.map((clip, i) => {
            const w = Math.max(18, pieceLength(clip) * pps), on = selectedClip === i;
            return <Pressable key={clip.id} accessibilityRole="button" accessibilityLabel={`Clip ${i + 1}, ${clock(pieceLength(clip))}`} accessibilityState={{ selected: on }}
              onPress={() => { onSelectText(null); onSelectClip(on ? null : i); }}
              style={{ width: w, height: TRACK, marginRight: 2, borderRadius: 8, overflow: 'hidden', borderWidth: on ? 2 : 0, borderColor: '#ffd76a', backgroundColor: c.raised }}>
              <Filmstrip clip={clip} width={w} />
              <View pointerEvents="none" style={{ position: 'absolute', left: on ? HANDLE + 3 : 4, bottom: 3, flexDirection: 'row', gap: 4 }}>
                {clip.speed !== 1 ? <Badge>{`${clip.speed}x`}</Badge> : null}
                {clip.volume === 0 ? <Badge icon="volume-mute" /> : null}
                {clip.reverse ? <Badge icon="swap-horizontal" /> : null}
                {clip.fadeIn || clip.fadeOut ? <Badge icon="contrast-outline" /> : null}
              </View>
              {on ? <>
                <TrimHandle side="start" onMove={dx => trim(i, 'start', dx)} onDone={() => { grab.current = null; onTrimDone(); }} />
                <TrimHandle side="end" onMove={dx => trim(i, 'end', dx)} onDone={() => { grab.current = null; onTrimDone(); }} />
              </> : null}
            </Pressable>;
          })}
          <Pressable accessibilityRole="button" accessibilityLabel="Add a clip" onPress={onAddClip} style={{ width: 46, height: 46, marginLeft: 8, borderRadius: 10, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><Ionicons name="add" size={28} color="#000" /></Pressable>
        </View>
        <View style={{ height: 26, width: Math.max(total * pps, 1) }}>
          {project.texts.map(t => <Pressable key={t.id} accessibilityRole="button" accessibilityLabel={`Text ${t.text}`} onPress={() => { onSelectClip(null); onSelectText(selectedText === t.id ? null : t.id); }}
            style={{ position: 'absolute', left: t.start * pps, width: Math.max(24, (t.end - t.start) * pps), height: 24, borderRadius: 6, paddingHorizontal: 6, justifyContent: 'center', backgroundColor: selectedText === t.id ? '#ffd76a' : '#e8a33a55', borderWidth: 1, borderColor: '#e8a33a' }}>
            <Text numberOfLines={1} style={{ fontSize: 10, color: selectedText === t.id ? '#2a1d08' : '#fff', fontFamily: f.semibold }}>T  {t.text}</Text>
          </Pressable>)}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={project.music ? `Music: ${project.music.title}` : 'Add music'} onPress={onMusic}
          style={{ height: 26, width: Math.max(total * pps, 140), borderRadius: 6, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: project.music ? '#3aa7a355' : 'transparent', borderWidth: 1, borderColor: project.music ? '#3aa7a3' : c.border, borderStyle: project.music ? 'solid' : 'dashed' }}>
          <Ionicons name="musical-notes" size={12} color={project.music ? '#bff' : c.dim} />
          <Text numberOfLines={1} style={{ fontSize: 10, color: project.music ? '#dff' : c.dim, fontFamily: f.semibold }}>{project.music ? project.music.title : 'Add music'}</Text>
        </Pressable>
      </View>
    </ScrollView>
    <View pointerEvents="none" style={{ position: 'absolute', left: pad - 1, top: 12, bottom: 0, width: 2, backgroundColor: '#fff', borderRadius: 1, shadowColor: '#000', shadowOpacity: 0.6, shadowRadius: 3, elevation: 4 }} />
  </View>;
}

function Badge({ children, icon }: { children?: string; icon?: React.ComponentProps<typeof Ionicons>['name'] }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#000a', borderRadius: 4, paddingHorizontal: 4, paddingVertical: 1 }}>
    {icon ? <Ionicons name={icon} size={10} color="#fff" /> : null}
    {children ? <Text style={{ color: '#fff', fontSize: 9, fontFamily: f.semibold }}>{children}</Text> : null}
  </View>;
}
