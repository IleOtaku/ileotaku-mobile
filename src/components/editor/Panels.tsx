import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import Slider from '@react-native-community/slider';
import { LinearGradient } from 'expo-linear-gradient';
import { useVideoPlayer } from 'expo-video';
import Ionicons from '@expo/vector-icons/Ionicons';
import { favoriteSounds, popularSounds } from '@/lib/discovery';
import { cloudName } from '@/lib/clipMedia';
import { clock } from '@/lib/studio';
import { FILTERS, SPEEDS, TEXT_COLORS, TEXT_STYLES, MIN_PIECE_SECONDS, publicIdOf, projectLength, type ProjectClip, type TextLayer, type VideoProject } from '@/lib/videoProject';
import { previewFilter } from './EditorPreview';
import { useColors, fonts as f } from '@/lib/theme';
import type { Sound } from '@/shared/webTypes';

export function Panel({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const c = useColors();
  return <View style={{ backgroundColor: c.surface, borderTopLeftRadius: 18, borderTopRightRadius: 18, borderWidth: 1, borderColor: c.border, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12, gap: 10 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Text style={{ flex: 1, color: c.text, fontFamily: f.title, fontSize: 14 }}>{title}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Done" hitSlop={10} onPress={onClose} style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="checkmark" size={18} color={c.gold} /></Pressable>
    </View>
    {children}
  </View>;
}

export function Chip({ label, on, onPress, icon }: { label: string; on: boolean; onPress: () => void; icon?: React.ComponentProps<typeof Ionicons>['name'] }) {
  const c = useColors();
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 13, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: on ? c.gold : c.border, backgroundColor: on ? `${c.gold}22` : c.bg }}>
    {icon ? <Ionicons name={icon} size={13} color={on ? c.goldLight : c.muted} /> : null}
    <Text style={{ color: on ? c.goldLight : c.muted, fontFamily: on ? f.semibold : f.body, fontSize: 12 }}>{label}</Text>
  </Pressable>;
}

function Row({ label, value, children }: { label: string; value?: string; children: React.ReactNode }) {
  const c = useColors();
  return <View style={{ gap: 2 }}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ color: c.text, fontFamily: f.semibold, fontSize: 12 }}>{label}</Text>{value ? <Text style={{ color: c.muted, fontFamily: f.body, fontSize: 12 }}>{value}</Text> : null}</View>
    {children}
  </View>;
}

function Range({ label, value, min, max, step, format, onLive, onDone }: { label: string; value: number; min: number; max: number; step?: number; format?: (n: number) => string; onLive: (n: number) => void; onDone: (n: number) => void }) {
  const c = useColors();
  return <Row label={label} value={format ? format(value) : String(Math.round(value))}>
    <Slider accessibilityLabel={label} minimumValue={min} maximumValue={Math.max(min + 0.001, max)} value={value} step={step ?? 1} minimumTrackTintColor={c.gold} maximumTrackTintColor={c.border} thumbTintColor={c.goldLight} onValueChange={onLive} onSlidingComplete={onDone} style={{ height: 36 }} />
  </Row>;
}

type Edit = { live: (u: (p: VideoProject) => VideoProject) => void; commit: (u: (p: VideoProject) => VideoProject) => void };
const setClip = (index: number, patch: Partial<ProjectClip>) => (p: VideoProject) => ({ ...p, clips: p.clips.map((c, i) => i === index ? { ...c, ...patch } : c) });

export function SpeedPanel({ project, index, edit, onClose }: { project: VideoProject; index: number; edit: Edit; onClose: () => void }) {
  const clip = project.clips[index];
  if (!clip) return null;
  return <Panel title="Speed" onClose={onClose}>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{SPEEDS.map(s => <Chip key={s} label={`${s}x`} on={clip.speed === s} onPress={() => edit.commit(setClip(index, { speed: s }))} />)}</View>
    <Text style={{ color: '#a89a86', fontFamily: f.body, fontSize: 11 }}>This clip lasts {clock((clip.end - clip.start) / clip.speed)} at {clip.speed}x. Sound changes speed with the picture.</Text>
  </Panel>;
}

export function VolumePanel({ project, index, edit, onClose }: { project: VideoProject; index: number; edit: Edit; onClose: () => void }) {
  const clip = project.clips[index];
  if (!clip) return null;
  return <Panel title="Clip volume" onClose={onClose}>
    <Range label="Original sound" value={clip.volume} min={0} max={200} step={5} format={n => n === 0 ? 'Muted' : `${n}%`} onLive={n => edit.live(setClip(index, { volume: n }))} onDone={n => edit.commit(setClip(index, { volume: n }))} />
    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
      <Chip icon="volume-mute" label="Mute" on={clip.volume === 0} onPress={() => edit.commit(setClip(index, { volume: clip.volume === 0 ? 100 : 0 }))} />
      <Chip icon="copy-outline" label="Apply to all clips" on={false} onPress={() => edit.commit(p => ({ ...p, clips: p.clips.map(c => ({ ...c, volume: clip.volume })) }))} />
    </View>
  </Panel>;
}

export function TrimPanel({ project, index, edit, onClose }: { project: VideoProject; index: number; edit: Edit; onClose: () => void }) {
  const clip = project.clips[index];
  if (!clip) return null;
  const duration = clip.source.duration ?? clip.end;
  return <Panel title="Trim" onClose={onClose}>
    <Range label="Start" value={clip.start} min={0} max={clip.end - MIN_PIECE_SECONDS} step={0.05} format={clock} onLive={n => edit.live(setClip(index, { start: n }))} onDone={n => edit.commit(setClip(index, { start: n }))} />
    <Range label="End" value={clip.end} min={clip.start + MIN_PIECE_SECONDS} max={duration} step={0.05} format={clock} onLive={n => edit.live(setClip(index, { end: n }))} onDone={n => edit.commit(setClip(index, { end: n }))} />
    <Text style={{ color: '#a89a86', fontFamily: f.body, fontSize: 11 }}>Tip: drag the gold handles on the timeline too.</Text>
  </Panel>;
}

export function TextPanel({ project, id, edit, onDelete, onClose }: { project: VideoProject; id: string; edit: Edit; onDelete: () => void; onClose: () => void }) {
  const c = useColors(), layer = project.texts.find(t => t.id === id), total = projectLength(project);
  if (!layer) return null;
  const set = (patch: Partial<TextLayer>) => (p: VideoProject) => ({ ...p, texts: p.texts.map(t => t.id === id ? { ...t, ...patch } : t) });
  return <Panel title="Text" onClose={onClose}>
    <TextInput value={layer.text} autoFocus={layer.text === 'Tap to edit'} selectTextOnFocus maxLength={120} multiline onChangeText={text => edit.live(set({ text }))} onEndEditing={() => edit.commit(p => p)} placeholder="Say something" placeholderTextColor={c.dim} accessibilityLabel="Text"
      style={{ color: c.text, fontFamily: f.body, fontSize: 15, borderRadius: 12, borderWidth: 1, borderColor: c.border, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: c.bg, maxHeight: 80 }} />
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {(Object.keys(TEXT_STYLES) as (keyof typeof TEXT_STYLES)[]).map(s => <Chip key={s} label={TEXT_STYLES[s].label} on={layer.style === s} onPress={() => edit.commit(set({ style: s }))} />)}
    </ScrollView>
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
      {TEXT_COLORS.map(col => <Pressable key={col} accessibilityRole="button" accessibilityLabel={`Colour ${col}`} accessibilityState={{ selected: layer.color === col }} onPress={() => edit.commit(set({ color: col }))} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: col, borderWidth: layer.color === col ? 3 : 1, borderColor: layer.color === col ? c.gold : '#ffffff44' }} />)}
    </View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {(['top', 'middle', 'bottom'] as const).map(p => <Chip key={p} label={p[0]!.toUpperCase() + p.slice(1)} on={layer.position === p} onPress={() => edit.commit(set({ position: p }))} />)}
      {(['s', 'm', 'l'] as const).map(s => <Chip key={s} label={s.toUpperCase()} on={layer.size === s} onPress={() => edit.commit(set({ size: s }))} />)}
      <Chip icon="square" label="Box" on={layer.background} onPress={() => edit.commit(set({ background: !layer.background }))} />
    </View>
    <Range label="Shows from" value={layer.start} min={0} max={Math.max(0, layer.end - MIN_PIECE_SECONDS)} step={0.1} format={clock} onLive={n => edit.live(set({ start: n }))} onDone={n => edit.commit(set({ start: n }))} />
    <Range label="Until" value={layer.end} min={layer.start + MIN_PIECE_SECONDS} max={total} step={0.1} format={clock} onLive={n => edit.live(set({ end: n }))} onDone={n => edit.commit(set({ end: n }))} />
    <Pressable accessibilityRole="button" onPress={onDelete} style={{ flexDirection: 'row', gap: 6, alignItems: 'center', alignSelf: 'flex-start' }}><Ionicons name="trash-outline" size={15} color={c.danger} /><Text style={{ color: c.danger, fontFamily: f.semibold, fontSize: 12 }}>Delete text</Text></Pressable>
  </Panel>;
}

export function FilterPanel({ project, edit, onClose }: { project: VideoProject; edit: Edit; onClose: () => void }) {
  const c = useColors();
  return <Panel title="Filters" onClose={onClose}>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
      {FILTERS.map(x => <Pressable key={x.id} accessibilityRole="button" accessibilityLabel={x.label} accessibilityState={{ selected: project.filter === x.id }} onPress={() => edit.commit(p => ({ ...p, filter: x.id }))} style={{ alignItems: 'center', gap: 5 }}>
        <View style={{ width: 58, height: 72, borderRadius: 10, overflow: 'hidden', borderWidth: 2, borderColor: project.filter === x.id ? c.gold : 'transparent' }}>
          <View style={{ flex: 1, filter: previewFilter(x.id, { brightness: 0, contrast: 0, saturation: 0, vignette: false }) }}>
            <LinearGradient colors={['#f7b267', '#f4845f', '#5c80bc', '#2b2d42']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1 }} />
          </View>
        </View>
        <Text style={{ color: project.filter === x.id ? c.goldLight : c.muted, fontFamily: f.semibold, fontSize: 11 }}>{x.label}</Text>
      </Pressable>)}
    </ScrollView>
  </Panel>;
}

export function AdjustPanel({ project, edit, onClose }: { project: VideoProject; edit: Edit; onClose: () => void }) {
  const c = useColors(), a = project.adjust;
  const set = (patch: Partial<VideoProject['adjust']>) => (p: VideoProject) => ({ ...p, adjust: { ...p.adjust, ...patch } });
  const signed = (n: number) => (n > 0 ? `+${n}` : String(n));
  return <Panel title="Adjust" onClose={onClose}>
    <Range label="Brightness" value={a.brightness} min={-50} max={50} format={signed} onLive={n => edit.live(set({ brightness: n }))} onDone={n => edit.commit(set({ brightness: n }))} />
    <Range label="Contrast" value={a.contrast} min={-50} max={50} format={signed} onLive={n => edit.live(set({ contrast: n }))} onDone={n => edit.commit(set({ contrast: n }))} />
    <Range label="Saturation" value={a.saturation} min={-100} max={100} format={signed} onLive={n => edit.live(set({ saturation: n }))} onDone={n => edit.commit(set({ saturation: n }))} />
    <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={{ flex: 1, color: c.text, fontFamily: f.semibold, fontSize: 12 }}>Vignette</Text><Switch accessibilityLabel="Vignette" value={a.vignette} onValueChange={v => edit.commit(set({ vignette: v }))} trackColor={{ true: c.gold }} /></View>
    <Chip icon="refresh" label="Reset" on={false} onPress={() => edit.commit(set({ brightness: 0, contrast: 0, saturation: 0, vignette: false }))} />
  </Panel>;
}

export function FormatPanel({ project, edit, onClose }: { project: VideoProject; edit: Edit; onClose: () => void }) {
  return <Panel title="Format" onClose={onClose}>
    <Row label="Frame"><View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
      {([['9:16', 'phone-portrait-outline'], ['1:1', 'square-outline'], ['16:9', 'tv-outline']] as const).map(([a, icon]) => <Chip key={a} icon={icon} label={a} on={project.aspect === a} onPress={() => edit.commit(p => ({ ...p, aspect: a }))} />)}
    </View></Row>
    <Row label="Fit"><View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
      <Chip label="Fill" on={project.fit === 'fill'} onPress={() => edit.commit(p => ({ ...p, fit: 'fill' }))} />
      <Chip label="Fit (black bars)" on={project.fit === 'fit'} onPress={() => edit.commit(p => ({ ...p, fit: 'fit' }))} />
      <Chip label="Fit (blurred)" on={project.fit === 'blur'} onPress={() => edit.commit(p => ({ ...p, fit: 'blur' }))} />
    </View></Row>
  </Panel>;
}

export function CoverPanel({ project, time, edit, onSeek, onClose }: { project: VideoProject; time: number; edit: Edit; onSeek: (t: number) => void; onClose: () => void }) {
  const total = projectLength(project);
  return <Panel title="Cover" onClose={onClose}>
    <Range label="Cover frame" value={project.cover} min={0} max={Math.max(0.05, total - 0.05)} step={0.05} format={clock} onLive={n => { edit.live(p => ({ ...p, cover: n })); onSeek(n); }} onDone={n => edit.commit(p => ({ ...p, cover: n }))} />
    <Chip icon="locate-outline" label={`Use the playhead (${clock(time)})`} on={false} onPress={() => edit.commit(p => ({ ...p, cover: time }))} />
    <Text style={{ color: '#a89a86', fontFamily: f.body, fontSize: 11 }}>This frame, with your look applied, is what people see before it plays.</Text>
  </Panel>;
}

/** Pick a sound from IleOtaku's library: the most used sounds and your favourites. */
export function MusicPanel({ uid, project, edit, onClose }: { uid: string; project: VideoProject; edit: Edit; onClose: () => void }) {
  const c = useColors();
  const [sounds, setSounds] = useState<Sound[] | null>(null), [favs, setFavs] = useState<Sound[]>([]), [q, setQ] = useState(''), [tab, setTab] = useState<'popular' | 'favourites'>('popular'), [trying, setTrying] = useState<string | null>(null);
  const preview = useVideoPlayer(null, p => { p.loop = true; });
  useEffect(() => {
    let live = true;
    void popularSounds(40).then(s => { if (live) setSounds(s); }).catch(() => { if (live) setSounds([]); });
    void favoriteSounds(uid).then(s => { if (live) setFavs(s); }).catch(() => {});
    return () => { live = false; };
  }, [uid]);
  useEffect(() => () => preview.pause(), [preview]);
  const usable = (s: Sound) => { try { publicIdOf(s.url, cloudName); return true; } catch { return false; } };
  const list = useMemo(() => (tab === 'popular' ? sounds ?? [] : favs).filter(usable).filter(s => !q.trim() || s.title.toLowerCase().includes(q.trim().toLowerCase())), [tab, sounds, favs, q]);
  const tryOut = async (s: Sound) => {
    if (trying === s.id) { preview.pause(); setTrying(null); return; }
    setTrying(s.id);
    try { await preview.replaceAsync({ uri: s.url }); preview.play(); } catch { setTrying(null); }
  };
  const music = project.music, total = projectLength(project);
  return <Panel title="Music" onClose={() => { preview.pause(); onClose(); }}>
    {music ? <View style={{ gap: 6, padding: 10, borderRadius: 12, backgroundColor: '#3aa7a322', borderWidth: 1, borderColor: '#3aa7a3' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Ionicons name="musical-notes" size={16} color="#9ff" /><Text numberOfLines={1} style={{ flex: 1, color: c.text, fontFamily: f.semibold }}>{music.title}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Remove music" onPress={() => edit.commit(p => ({ ...p, music: null }))}><Ionicons name="close-circle" size={20} color={c.muted} /></Pressable></View>
      <Range label="Music volume" value={music.volume} min={0} max={200} step={5} format={n => `${n}%`} onLive={n => edit.live(p => ({ ...p, music: p.music ? { ...p.music, volume: n } : null }))} onDone={n => edit.commit(p => ({ ...p, music: p.music ? { ...p.music, volume: n } : null }))} />
      <Range label="Start the song at" value={music.offset} min={0} max={120} step={0.5} format={clock} onLive={n => edit.live(p => ({ ...p, music: p.music ? { ...p.music, offset: n } : null }))} onDone={n => edit.commit(p => ({ ...p, music: p.music ? { ...p.music, offset: n } : null }))} />
      <Chip icon="volume-mute" label="Mute the clips’ own sound" on={project.clips.every(x => x.volume === 0)} onPress={() => { const mute = !project.clips.every(x => x.volume === 0); edit.commit(p => ({ ...p, clips: p.clips.map(x => ({ ...x, volume: mute ? 0 : 100 })) })); }} />
    </View> : null}
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Chip label="Popular" on={tab === 'popular'} onPress={() => setTab('popular')} />
      <Chip icon="heart" label="Favourites" on={tab === 'favourites'} onPress={() => setTab('favourites')} />
    </View>
    <TextInput value={q} onChangeText={setQ} placeholder="Search sounds" placeholderTextColor={c.dim} accessibilityLabel="Search sounds" style={{ color: c.text, fontFamily: f.body, borderRadius: 12, borderWidth: 1, borderColor: c.border, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: c.bg }} />
    <ScrollView style={{ maxHeight: 190 }} nestedScrollEnabled>
      {sounds === null ? <ActivityIndicator color={c.gold} /> : list.length === 0 ? <Text style={{ color: c.muted, fontFamily: f.body, fontSize: 12, padding: 8 }}>{tab === 'favourites' ? 'Favourite a sound from its sound page to see it here.' : 'No sounds match.'}</Text> : list.map(s => <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={trying === s.id ? `Stop ${s.title}` : `Listen to ${s.title}`} onPress={() => { void tryOut(s); }} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={trying === s.id ? 'pause' : 'play'} size={15} color={c.gold} /></Pressable>
        <View style={{ flex: 1 }}><Text numberOfLines={1} style={{ color: c.text, fontFamily: f.semibold, fontSize: 13 }}>{s.title}</Text><Text numberOfLines={1} style={{ color: c.dim, fontFamily: f.body, fontSize: 11 }}>{s.uploaderName}{s.duration ? ` · ${clock(s.duration)}` : ''} · {s.usageCount} videos</Text></View>
        <Pressable accessibilityRole="button" accessibilityLabel={`Use ${s.title}`} onPress={() => { preview.pause(); setTrying(null); edit.commit(p => ({ ...p, music: { soundId: s.id, title: s.title, url: s.url, offset: 0, volume: 100 } })); }} style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 16, backgroundColor: music?.soundId === s.id ? c.raised : c.gold }}>
          <Text style={{ color: music?.soundId === s.id ? c.gold : '#1d1408', fontFamily: f.semibold, fontSize: 12 }}>{music?.soundId === s.id ? 'Using' : 'Use'}</Text>
        </Pressable>
      </View>)}
    </ScrollView>
    {total ? <Text style={{ color: c.dim, fontFamily: f.body, fontSize: 11 }}>The song plays under the whole {clock(total)} video, and your post links to its sound page.</Text> : null}
  </Panel>;
}
