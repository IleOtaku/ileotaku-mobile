import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, DeviceEventEmitter, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { FadeIn, FadeInDown, FadeInUp, ReduceMotion } from 'react-native-reanimated';
import { useSession } from '@/providers/Session';
import { useLoad } from '@/hooks/useLoad';
import { useProjectHistory } from '@/hooks/useProjectHistory';
import { clipExists, deleteProject, importProjectClip, pruneClips, readProjects, saveProject } from '@/lib/videoDrafts';
import { exportProject, type ExportStage } from '@/lib/videoExport';
import { shareFinishedClip } from '@/lib/clipMedia';
import { newClipDraft, publishVideo } from '@/lib/publishClip';
import { CLIP_PUBLISHED } from '@/lib/studioEvents';
import { clock, editingApps, type ClipSource } from '@/lib/studio';
import { MAX_PROJECT_CLIPS, MAX_TEXTS, addText, clipFrom, duplicateClip, locate, moveClip, newProject, projectLength, projectProblem, removeClip, splitAt, type Compiled, type VideoProject } from '@/lib/videoProject';
import { readableError } from '@/lib/policy';
import { useColors, fonts as f } from '@/lib/theme';
import { Busy, Button, IconButton, Label, Notice, type } from '@/components/ui';
import { MotionPressable, Reveal } from '@/components/Motion';
import { NativeSheet } from '@/components/NativeSheet';
import { EditorPreview } from '@/components/editor/EditorPreview';
import { Timeline } from '@/components/editor/Timeline';
import { AdjustPanel, Chip, CoverPanel, FilterPanel, FormatPanel, MusicPanel, SpeedPanel, TextPanel, TrimPanel, VolumePanel } from '@/components/editor/Panels';

export default function VideoEditorRoute() {
  const { user, profile, loading } = useSession();
  if (loading) return <Busy />;
  if (!user || !profile) return <Notice title="Make videos with a real editor." detail="Sign in to cut clips together, add text and music, and post to the feed." action="Sign in" onAction={() => router.push('/auth')} />;
  return <Projects key={user.uid} uid={user.uid} />;
}

function Projects({ uid }: { uid: string }) {
  const c = useColors();
  const projects = useLoad(() => readProjects(uid), uid), [open, setOpen] = useState<VideoProject | null>(null);
  const start = async () => {
    try { const p = newProject(newClipDraft().id); await saveProject(uid, p); setOpen(p); }
    catch (e) { Alert.alert('Couldn’t start a project', readableError(e)); }
  };
  if (open) return <Editor key={`${uid}:${open.id}`} uid={uid} initial={open} onClose={() => { setOpen(null); void projects.reload(); }} />;
  return <SafeAreaView edges={['left', 'right', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
    <Stack.Screen options={{ title: 'Video editor' }} />
    <ScrollView contentContainerStyle={{ padding: 22, gap: 22, paddingBottom: 40 }}>
      <Reveal><LinearGradient colors={['#1d2b3e', '#16121d', c.surface]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 26, padding: 24, gap: 16, borderWidth: 1, borderColor: '#2f4b6b' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Label>VIDEO EDITOR</Label><Ionicons name="film" size={24} color="#8ec5ff" /></View>
        <Text style={[type.title, { fontSize: 30, lineHeight: 37 }]}>Cut it. Score it.{'\n'}Post it.</Text>
        <Text style={[type.body, { color: '#b9c7d8' }]}>Up to {MAX_PROJECT_CLIPS} clips on a real timeline: split, trim, speed, text, music from the sound library, filters and more. Rendered in full HD.</Text>
        <Button title="New project" onPress={() => { void start(); }} />
      </LinearGradient></Reveal>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {[['cut-outline', 'Split & trim'], ['speedometer-outline', 'Speed'], ['text-outline', 'Text'], ['musical-notes-outline', 'Music'], ['color-filter-outline', 'Filters'], ['arrow-undo-outline', 'Undo']].map(([icon, label]) => <View key={label} style={{ flexDirection: 'row', gap: 6, alignItems: 'center', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}><Ionicons name={icon as 'cut-outline'} size={13} color={c.gold} /><Text style={type.small}>{label}</Text></View>)}
      </View>
      <View style={{ gap: 12 }}>
        <Text style={type.heading}>Projects</Text>
        {projects.loading ? <Busy /> : !projects.data?.length ? <Text style={type.small}>Your projects save on this device as you edit.</Text> : projects.data.map((p, i) => <Animated.View key={p.id} entering={FadeInDown.delay(i * 40).reduceMotion(ReduceMotion.System)}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 18, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
            <MotionPressable accessibilityLabel={`Open project ${p.caption || 'Untitled'}`} onPress={() => setOpen(p)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 48, height: 64, borderRadius: 10, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="film-outline" size={22} color={c.gold} /></View>
              <View style={{ flex: 1, gap: 3 }}><Text numberOfLines={1} style={{ fontFamily: f.title, color: c.text }}>{p.caption || 'Untitled project'}</Text><Text style={type.small}>{p.clips.length} clip{p.clips.length === 1 ? '' : 's'} · {clock(projectLength(p))} · {new Date(p.updatedAt).toLocaleDateString()}</Text></View>
            </MotionPressable>
            <IconButton name="trash-outline" label="Delete project" onPress={() => Alert.alert('Delete this project?', 'Its copied clips are removed from this device.', [{ text: 'Keep', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { void deleteProject(uid, p.id).then(() => projects.reload()).catch(e => Alert.alert('Couldn’t delete it', readableError(e))); } }])} />
          </View>
        </Animated.View>)}
      </View>
      <MotionPressable accessibilityRole="button" onPress={() => router.push('/studio')} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: c.border }}>
        <Ionicons name="cloud-upload-outline" size={18} color={c.muted} /><Text style={[type.small, { flex: 1 }]}>Already edited in CapCut or Alight Motion? Use the quick Clip Studio to post a finished export.</Text><Ionicons name="chevron-forward" size={16} color={c.dim} />
      </MotionPressable>
    </ScrollView>
  </SafeAreaView>;
}

type Tool = null | 'trim' | 'speed' | 'volume' | 'text' | 'music' | 'filter' | 'adjust' | 'format' | 'cover';
type Rendered = Compiled & { uri: string; key: string };
const renderKey = (p: VideoProject) => JSON.stringify([p.clips.map(c => [c.source.uri, c.start, c.end, c.speed, c.volume, c.reverse, c.fadeIn, c.fadeOut]), p.texts, p.music, p.aspect, p.fit, p.filter, p.adjust, p.cover]);

function Editor({ uid, initial, onClose }: { uid: string; initial: VideoProject; onClose: () => void }) {
  const c = useColors(), { height } = useWindowDimensions();
  const h = useProjectHistory(uid, initial), project = h.project;
  const [rawTime, setTime] = useState(0), [playing, setPlaying] = useState(false), [pps, setPps] = useState(56);
  const [rawClip, setClip] = useState<number | null>(null), [rawText, setText] = useState<string | null>(null), [tool, setTool] = useState<Tool>(null);
  const [importing, setImporting] = useState(false), [exporting, setExporting] = useState(false), [stage, setStage] = useState<ExportStage | null>(null), [error, setError] = useState('');
  const [rendered, setRendered] = useState<Rendered | null>(null), [posting, setPosting] = useState(false), [exportOpen, setExportOpen] = useState(false);
  const task = useRef<AbortController | null>(null), active = useRef(true);
  const total = projectLength(project), time = Math.min(rawTime, total), missing = project.clips.filter(x => !clipExists(x.source)).length;
  const edit = { live: h.live, commit: h.commit };
  useEffect(() => { active.current = true; return () => { active.current = false; task.current?.abort(); }; }, []);
  // Selections that an undo or delete removed simply stop being selected.
  const clip = rawClip !== null && rawClip < project.clips.length ? rawClip : null, text = rawText && project.texts.some(t => t.id === rawText) ? rawText : null;
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (tool) { setTool(null); return true; } if (clip !== null || text) { setClip(null); setText(null); return true; } void close(); return true; });
    return () => sub.remove();
  });
  const tap = () => { void Haptics.selectionAsync().catch(() => {}); };

  async function addClips(from: 'library' | 'files') {
    if (importing) return;
    setImporting(true); setError('');
    try {
      const room = MAX_PROJECT_CLIPS - project.clips.length;
      if (room <= 0) throw Error(`A project holds up to ${MAX_PROJECT_CLIPS} clips.`);
      let picked: { uri: string; name: string; mimeType?: string; duration?: number; width?: number; height?: number }[] = [];
      if (from === 'library') {
        const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], allowsMultipleSelection: true, selectionLimit: room, orderedSelection: true });
        if (!r.canceled) picked = r.assets.map(a => ({ uri: a.uri, name: a.fileName || a.uri.split('/').at(-1) || 'clip.mp4', mimeType: a.mimeType, duration: a.duration ? a.duration / 1000 : undefined, width: a.width, height: a.height }));
      } else {
        const r = await DocumentPicker.getDocumentAsync({ type: ['video/*'], multiple: true, copyToCacheDirectory: true });
        if (!r.canceled) picked = r.assets.map(a => ({ uri: a.uri, name: a.name, mimeType: a.mimeType }));
      }
      if (!picked.length || !active.current) return;
      const sources: ClipSource[] = [];
      for (const input of picked.slice(0, room)) sources.push(await importProjectClip(uid, project.id, input));
      const unknown = sources.filter(s => !s.duration);
      if (unknown.length) throw Error('Some videos didn’t report their length. Choose them from your gallery instead.');
      const at = clip !== null ? clip + 1 : project.clips.length;
      h.commit(p => ({ ...p, clips: [...p.clips.slice(0, at), ...sources.map(clipFrom), ...p.clips.slice(at)] }));
      tap();
    } catch (e) { if (active.current) setError(readableError(e)); }
    finally { if (active.current) setImporting(false); }
  }
  const pickClips = () => Alert.alert('Add clips', undefined, [{ text: 'From gallery', onPress: () => { void addClips('library'); } }, { text: 'From Files', onPress: () => { void addClips('files'); } }, { text: 'Cancel', style: 'cancel' }]);

  async function close() {
    task.current?.abort();
    try { const saved = await h.flush(); pruneClips(uid, saved); } catch { /* The project list still has the last saved copy. */ }
    onClose();
  }
  async function render() {
    if (exporting) return;
    const controller = new AbortController(); task.current = controller;
    setExporting(true); setError(''); setStage(null); setPlaying(false);
    try {
      const out = await exportProject(uid, await h.flush(), controller.signal, s => { if (active.current) setStage(s); }, p => h.commit(() => p));
      if (active.current) setRendered({ ...out.compiled, uri: out.uri, key: renderKey(out.project) });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e) { if (active.current) setError(controller.signal.aborted ? 'Stopped. Your project is saved.' : readableError(e)); }
    finally { task.current = null; if (active.current) { setExporting(false); setStage(null); } }
  }
  async function post() {
    if (!rendered || posting) return;
    setPosting(true); setError('');
    try {
      const p = await h.flush();
      await publishVideo(uid, { id: p.id, caption: p.caption, editingApp: p.editingApp, delivery: { videoUrl: rendered.videoUrl, posterUrl: rendered.posterUrl, duration: rendered.duration }, sound: p.music?.soundId ? { id: p.music.soundId, title: p.music.title, url: p.music.url } : null });
      await deleteProject(uid, p.id).catch(() => {});
      DeviceEventEmitter.emit(CLIP_PUBLISHED, uid);
      Alert.alert('It’s live', 'Your video is on the feed, on the app and the website.');
      router.replace('/(tabs)/feed');
    } catch (e) { if (active.current) setError(readableError(e)); }
    finally { if (active.current) setPosting(false); }
  }

  const fresh = rendered && rendered.key === renderKey(project) ? rendered : null;
  const selected = clip !== null ? project.clips[clip] : undefined;
  const clipTools: [string, React.ComponentProps<typeof Ionicons>['name'], () => void, boolean?][] = selected ? [
    ['Split', 'cut-outline', () => { const at = locate(project, time); if (!at || at.index !== clip) { setError('Move the playhead onto this clip to split it.'); return; } h.commit(p => splitAt(p, time)); tap(); }],
    ['Trim', 'resize-outline', () => setTool('trim'), tool === 'trim'],
    ['Speed', 'speedometer-outline', () => setTool('speed'), tool === 'speed'],
    ['Volume', 'volume-high-outline', () => setTool('volume'), tool === 'volume'],
    ['Fade in', 'sunny-outline', () => h.commit(p => ({ ...p, clips: p.clips.map((x, i) => i === clip ? { ...x, fadeIn: !x.fadeIn } : x) })), selected.fadeIn],
    ['Fade out', 'moon-outline', () => h.commit(p => ({ ...p, clips: p.clips.map((x, i) => i === clip ? { ...x, fadeOut: !x.fadeOut } : x) })), selected.fadeOut],
    ['Reverse', 'swap-horizontal-outline', () => h.commit(p => ({ ...p, clips: p.clips.map((x, i) => i === clip ? { ...x, reverse: !x.reverse } : x) })), selected.reverse],
    ['Duplicate', 'copy-outline', () => { h.commit(p => duplicateClip(p, clip!)); tap(); }],
    ['Move left', 'arrow-back-outline', () => { if (clip! > 0) { h.commit(p => moveClip(p, clip!, clip! - 1)); setClip(clip! - 1); } }],
    ['Move right', 'arrow-forward-outline', () => { if (clip! < project.clips.length - 1) { h.commit(p => moveClip(p, clip!, clip! + 1)); setClip(clip! + 1); } }],
    ['Delete', 'trash-outline', () => { h.commit(p => removeClip(p, clip!)); setClip(null); setTool(null); tap(); }],
  ] : [];
  const mainTools: [string, React.ComponentProps<typeof Ionicons>['name'], () => void, boolean?][] = [
    ['Edit', 'cut-outline', () => { const at = locate(project, time); if (at) setClip(at.index); }],
    ['Music', 'musical-notes-outline', () => setTool('music'), tool === 'music'],
    ['Text', 'text-outline', () => { if (project.texts.length >= MAX_TEXTS) { setError(`Up to ${MAX_TEXTS} texts per video.`); return; } const r = addText(project, time); h.commit(() => r.project); setText(r.id); setTool('text'); }],
    ['Filters', 'color-filter-outline', () => setTool('filter'), tool === 'filter'],
    ['Adjust', 'options-outline', () => setTool('adjust'), tool === 'adjust'],
    ['Format', 'crop-outline', () => setTool('format'), tool === 'format'],
    ['Cover', 'image-outline', () => setTool('cover'), tool === 'cover'],
    ['Add clip', 'add-circle-outline', pickClips],
  ];
  const tools = selected ? clipTools : mainTools;
  const panel = tool === 'trim' && clip !== null ? <TrimPanel project={project} index={clip} edit={edit} onClose={() => setTool(null)} />
    : tool === 'speed' && clip !== null ? <SpeedPanel project={project} index={clip} edit={edit} onClose={() => setTool(null)} />
    : tool === 'volume' && clip !== null ? <VolumePanel project={project} index={clip} edit={edit} onClose={() => setTool(null)} />
    : tool === 'text' && text ? <TextPanel project={project} id={text} edit={edit} onDelete={() => { h.commit(p => ({ ...p, texts: p.texts.filter(t => t.id !== text) })); setText(null); setTool(null); }} onClose={() => { setTool(null); setText(null); }} />
    : tool === 'music' ? <MusicPanel uid={uid} project={project} edit={edit} onClose={() => setTool(null)} />
    : tool === 'filter' ? <FilterPanel project={project} edit={edit} onClose={() => setTool(null)} />
    : tool === 'adjust' ? <AdjustPanel project={project} edit={edit} onClose={() => setTool(null)} />
    : tool === 'format' ? <FormatPanel project={project} edit={edit} onClose={() => setTool(null)} />
    : tool === 'cover' ? <CoverPanel project={project} time={time} edit={edit} onSeek={t => { setPlaying(false); setTime(t); }} onClose={() => setTool(null)} />
    : null;
  const problem = projectProblem(project);
  const previewHeight = Math.max(220, height * (panel ? 0.32 : 0.44));

  return <SafeAreaView edges={['left', 'right', 'bottom', 'top']} style={{ flex: 1, backgroundColor: '#0b0a09' }}>
    <Stack.Screen options={{ headerShown: false }} />
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, gap: 6 }}>
        <IconButton name="close" label="Save and close" onPress={() => { void close(); }} />
        <Text numberOfLines={1} style={{ flex: 1, color: h.status.startsWith('Not saved') ? c.danger : c.dim, fontFamily: f.body, fontSize: 11 }}>{h.status}</Text>
        <IconButton name="arrow-undo" label="Undo" disabled={!h.canUndo} onPress={() => { h.undo(); tap(); }} />
        <IconButton name="arrow-redo" label="Redo" disabled={!h.canRedo} onPress={() => { h.redo(); tap(); }} />
        <MotionPressable accessibilityRole="button" accessibilityLabel="Export" disabled={!!problem} onPress={() => { setPlaying(false); setExportOpen(true); }} style={{ marginLeft: 4, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 18, backgroundColor: problem ? c.raised : c.gold }}>
          <Text style={{ color: problem ? c.dim : '#1d1408', fontFamily: f.semibold }}>Export</Text>
        </MotionPressable>
      </View>
      <EditorPreview project={project} time={time} playing={playing} maxHeight={previewHeight} selectedText={text} onTime={setTime} onPlaying={setPlaying} onSelectText={id => { setClip(null); setText(id); setTool('text'); }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 6, gap: 10 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={playing ? 'Pause' : 'Play'} disabled={!project.clips.length} onPress={() => setPlaying(!playing)} hitSlop={8}><Ionicons name={playing ? 'pause' : 'play'} size={22} color="#fff" /></Pressable>
        <Text style={{ color: '#fff', fontFamily: f.semibold, fontSize: 12 }}>{clock(time)} <Text style={{ color: c.dim }}>/ {clock(total)}</Text></Text>
        <View style={{ flex: 1 }} />
        <IconButton name="remove" label="Zoom out" onPress={() => setPps(p => Math.max(20, Math.round(p / 1.4)))} />
        <IconButton name="add" label="Zoom in" onPress={() => setPps(p => Math.min(220, Math.round(p * 1.4)))} />
      </View>
      {missing ? <Text accessibilityRole="alert" style={{ color: c.danger, fontFamily: f.body, fontSize: 12, paddingHorizontal: 14 }}>{missing} clip{missing === 1 ? ' is' : 's are'} missing from this device. Delete {missing === 1 ? 'it' : 'them'} and add again.</Text> : null}
      {project.clips.length ? <Timeline project={project} time={time} playing={playing} pps={pps} selectedClip={clip} selectedText={text}
        onScrub={t => { setPlaying(false); setTime(t); }} onSelectClip={i => { setClip(i); setTool(null); }} onSelectText={id => { setText(id); setTool(id ? 'text' : null); }}
        onMusic={() => { setClip(null); setTool('music'); }} onAddClip={pickClips}
        onTrimLive={(i, next) => h.live(p => ({ ...p, clips: p.clips.map((x, j) => j === i ? next : x) }))} onTrimDone={() => h.commit(p => p)} />
        : <Animated.View entering={FadeIn} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 }}>
          <Button title={importing ? 'Adding…' : 'Add clips from gallery'} loading={importing} onPress={() => { void addClips('library'); }} />
          <Button secondary title="Import from Files" disabled={importing} onPress={() => { void addClips('files'); }} />
          <Text style={[type.small, { textAlign: 'center' }]}>Pick several at once; they land on the timeline in the order you tap them.</Text>
        </Animated.View>}
      {error ? <Pressable onPress={() => setError('')}><Text accessibilityRole="alert" style={{ color: c.danger, fontFamily: f.body, fontSize: 12, paddingHorizontal: 14, paddingVertical: 4 }}>{error}</Text></Pressable> : null}
      {importing && project.clips.length ? <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', paddingHorizontal: 14 }}><ActivityIndicator color={c.gold} size="small" /><Text style={type.small}>Adding clips…</Text></View> : null}
      <View style={{ flex: 1 }} />
      {panel ? <Animated.View entering={FadeInUp.springify().damping(18).reduceMotion(ReduceMotion.System)}>{panel}</Animated.View> : null}
      {project.clips.length ? <View style={{ borderTopWidth: 1, borderColor: '#ffffff14', backgroundColor: '#0f0d0b' }}>
        {selected ? <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingTop: 8 }}>
          <Text style={{ flex: 1, color: c.gold, fontFamily: f.semibold, fontSize: 11 }}>CLIP {clip! + 1} · {clock((selected.end - selected.start) / selected.speed)}</Text>
          <Pressable accessibilityRole="button" onPress={() => { setClip(null); setTool(null); }} hitSlop={8}><Text style={{ color: c.muted, fontFamily: f.semibold, fontSize: 12 }}>Done</Text></Pressable>
        </View> : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 8, paddingVertical: 8, gap: 2 }}>
          {tools.map(([label, icon, run, on]) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!on }} onPress={run} style={{ width: 66, alignItems: 'center', gap: 4, paddingVertical: 6, borderRadius: 12, backgroundColor: on ? '#ffffff12' : 'transparent' }}>
            <Ionicons name={icon} size={21} color={on ? c.gold : '#fff'} />
            <Text style={{ color: on ? c.gold : '#d9d2c7', fontFamily: f.body, fontSize: 10 }}>{label}</Text>
          </Pressable>)}
        </ScrollView>
      </View> : null}
    </KeyboardAvoidingView>
    {exportOpen ? <ExportSheet project={project} edit={edit} problem={problem} exporting={exporting} stage={stage} rendered={fresh} posting={posting} error={error}
      onRender={() => { void render(); }} onStop={() => task.current?.abort()} onPost={() => { void post(); }}
      onShare={() => { if (fresh) void shareFinishedClip(fresh.uri).catch(e => setError(readableError(e))); }}
      onClose={() => { if (!exporting && !posting) setExportOpen(false); }} /> : null}
  </SafeAreaView>;
}

function ExportSheet({ project, edit, problem, exporting, stage, rendered, posting, error, onRender, onStop, onPost, onShare, onClose }: {
  project: VideoProject; edit: { live: (u: (p: VideoProject) => VideoProject) => void; commit: (u: (p: VideoProject) => VideoProject) => void };
  problem: string | null; exporting: boolean; stage: ExportStage | null; rendered: Rendered | null; posting: boolean; error: string;
  onRender: () => void; onStop: () => void; onPost: () => void; onShare: () => void; onClose: () => void;
}) {
  const c = useColors();
  const percent = stage ? stage.percent : 0;
  const label = !stage ? 'Preparing…' : stage.stage === 'upload' ? `Uploading clip ${stage.clip} of ${stage.of}` : 'Rendering your video';
  return <NativeSheet title={rendered ? 'Ready to post' : 'Export'} close={onClose}>
    <View style={{ gap: 14 }}>
      <TextInput value={project.caption} onChangeText={caption => edit.live(p => ({ ...p, caption }))} onEndEditing={() => edit.commit(p => p)} editable={!exporting && !posting} multiline maxLength={500}
        placeholder="Caption · #hashtags" placeholderTextColor={c.dim} accessibilityLabel="Caption"
        style={{ minHeight: 84, textAlignVertical: 'top', color: c.text, fontFamily: f.body, fontSize: 15, borderRadius: 14, borderWidth: 1, borderColor: c.border, padding: 12, backgroundColor: c.bg }} />
      <Text style={[type.small, { textAlign: 'right', marginTop: -8 }]}>{project.caption.length}/500</Text>
      <View style={{ gap: 8 }}><Label>MADE WITH · OPTIONAL</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{editingApps.map(app => <Chip key={app.value} label={app.label} on={project.editingApp === app.value} onPress={() => edit.commit(p => ({ ...p, editingApp: p.editingApp === app.value ? null : app.value }))} />)}</View>
      </View>
      {project.music ? <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Ionicons name="musical-notes" size={14} color={c.gold} /><Text numberOfLines={1} style={[type.small, { flex: 1 }]}>Sound: {project.music.title}</Text></View> : null}
      {exporting ? <Animated.View entering={FadeIn} accessibilityLiveRegion="polite" style={{ gap: 10, padding: 14, borderRadius: 16, backgroundColor: c.raised }}>
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><ActivityIndicator color={c.gold} /><Text style={[type.body, { color: c.text, flex: 1 }]}>{label}</Text><Text style={type.small}>{percent}%</Text></View>
        <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: percent }} style={{ height: 5, borderRadius: 3, backgroundColor: c.border, overflow: 'hidden' }}><View style={{ height: 5, width: `${percent}%`, backgroundColor: c.gold }} /></View>
        <Text style={type.small}>Keep the app open. Uploaded clips are remembered, so stopping never loses them.</Text>
        <Button secondary title="Stop" onPress={onStop} />
      </Animated.View> : null}
      {error ? <Text accessibilityRole="alert" style={[type.body, { color: c.danger }]}>{error}</Text> : null}
      {rendered ? <>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Ionicons name="checkmark-circle" size={22} color={c.green} /><Text style={[type.body, { color: c.green, flex: 1 }]}>Your {clock(rendered.duration)} video is rendered.</Text></View>
        <Button title="Post to feed" loading={posting} disabled={posting} onPress={onPost} />
        <Button secondary title="Save / share the MP4" disabled={posting} onPress={onShare} />
        <Text style={type.small}>Posting makes it public on IleOtaku, on the app and the website.</Text>
      </> : !exporting ? <>
        <Button title="Render video" disabled={!!problem} onPress={onRender} />
        <Text style={type.small}>{problem ?? `Renders ${project.clips.length} clip${project.clips.length === 1 ? '' : 's'} with your edits as one full-HD MP4.`}</Text>
      </> : null}
    </View>
  </NativeSheet>;
}
