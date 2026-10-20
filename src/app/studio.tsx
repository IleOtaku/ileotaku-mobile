import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, DeviceEventEmitter, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSession } from '@/providers/Session';
import { useLoad } from '@/hooks/useLoad';
import { useClipDraft } from '@/hooks/useClipDraft';
import { deleteDraft, importClip, readDrafts, removeSource, saveDraft, sourceExists } from '@/lib/clipDrafts';
import { renderClip, shareFinishedClip, uploadClip } from '@/lib/clipMedia';
import { newClipDraft, publishClip } from '@/lib/publishClip';
import { CLIP_PUBLISHED } from '@/lib/studioEvents';
import { clock, editingApps, normalizeEdits, type ClipAspect, type ClipDraft } from '@/lib/studio';
import { readableError } from '@/lib/policy';
import { useColors, fonts as f } from '@/lib/theme';
import { Busy, Button, Field, IconButton, Label, Notice, type } from '@/components/ui';
import { MotionPressable, Reveal } from '@/components/Motion';
import { ClipPreview } from '@/components/ClipPreview';

export default function Studio() {
  const { user, profile, loading, error, retry } = useSession();
  if (loading) return <Busy />;
  if (error) return <Notice title="Your account couldn’t load." detail={error} action="Try again" onAction={retry} />;
  if (!user || !profile) return <Notice title="Your next great clip starts here." detail="Sign in to edit, save drafts and share with the community." action="Sign in" onAction={() => router.push('/auth')} />;
  return <AccountStudio key={user.uid} uid={user.uid} />;
}

function AccountStudio({ uid }: { uid: string }) {
  const c = useColors();

  const drafts = useLoad(() => readDrafts(uid), uid), [selected, setSelected] = useState<ClipDraft | null>(null), [creating, setCreating] = useState(false);
  async function create() {
    setCreating(true);
    try { const draft = newClipDraft(); await saveDraft(uid, draft); setSelected(draft); }
    catch (error) { Alert.alert('Couldn’t start a draft', readableError(error)); }
    finally { setCreating(false); }
  }
  if (selected) return <ClipEditor key={`${uid}:${selected.id}`} uid={uid} initial={selected} onClose={() => { setSelected(null); void drafts.reload(); }} />;
  return <SafeAreaView edges={['left', 'right', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}><ScrollView contentContainerStyle={{ padding: 22, gap: 24, paddingBottom: 35 }}>
    <Reveal><LinearGradient colors={['#3e2b16', '#1d1710', c.surface]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 26, padding: 26, gap: 20, borderWidth: 1, borderColor: '#76562b' }}><View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Label>THE CLIP STUDIO</Label><Ionicons name="sparkles" size={25} color={c.goldLight} /></View><Text style={[type.title, { fontSize: 32, lineHeight: 39 }]}>A little spark.{`\n`}A whole new story.</Text><Text style={[type.body, { color: '#d5c3a7' }]}>Bring your edit. Find your cut. Give it a home.</Text><Button title="Create a clip" loading={creating} onPress={() => { void create(); }} /></LinearGradient></Reveal>
    <Reveal delay={60}><View style={{ flexDirection: 'row', gap: 14, alignItems: 'center', padding: 18, backgroundColor: c.surface, borderRadius: 18, borderWidth: 1, borderColor: c.border }}><Ionicons name="cut-outline" color={c.gold} size={26} /><View style={{ flex: 1, gap: 4 }}><Text style={{ fontFamily: f.title, color: c.text, fontSize: 15 }}>Your tools, your style</Text><Text style={type.small}>Trim, reframe, pick a cover and control sound. Import exported videos from CapCut, Alight Motion, After Effects and more.</Text></View></View></Reveal>
    <View style={{ gap: 15 }}><View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Text style={type.heading}>Your drafts</Text><Text style={type.small}>{drafts.data?.length ?? 0} / 10 · this device</Text></View>
      {drafts.loading ? <Busy /> : drafts.error ? <Notice title="Drafts couldn’t load." detail={drafts.error} action="Try again" onAction={() => { void drafts.reload(); }} /> : !drafts.data?.length ? <View style={{ borderWidth: 1, borderStyle: 'dashed', borderColor: c.border, padding: 26, borderRadius: 20, gap: 8 }}><Ionicons name="film-outline" color={c.dim} size={28} /><Text style={[type.body, { color: c.text }]}>An empty canvas. For now.</Text><Text style={type.small}>Your unfinished clips stay here, ready when inspiration comes back.</Text></View> : drafts.data.map((draft, index) => <Reveal key={draft.id} delay={index * 35}><View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: 18, padding: 12, gap: 8 }}><MotionPressable accessibilityLabel={`Open draft ${draft.caption || draft.source?.name || 'Untitled clip'}`} onPress={() => setSelected(draft)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 13 }}><View style={{ width: 52, height: 65, borderRadius: 11, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="videocam-outline" size={23} color={c.gold} /></View><View style={{ flex: 1, gap: 5 }}><Text style={{ fontFamily: f.title, color: c.text, fontSize: 14 }} numberOfLines={1}>{draft.caption || draft.source?.name || 'Untitled clip'}</Text><Text style={type.small}>{draft.source?.duration ? clock(draft.edits.end - draft.edits.start) + ' · ' : ''}{new Date(draft.updatedAt).toLocaleDateString()}</Text></View></MotionPressable><IconButton name="trash-outline" label="Delete draft" onPress={() => Alert.alert('Delete this draft?', 'This removes its saved video from this device.', [{ text: 'Keep it', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { void deleteDraft(uid, draft.id).then(() => drafts.reload()).catch(error => Alert.alert('Couldn’t delete draft', readableError(error))); } }])} /></View></Reveal>)}
    </View><Text style={type.small}>Drafts belong to this account and device. Published clips appear on both the app and website.</Text>
  </ScrollView></SafeAreaView>;
}

const signature = (draft: ClipDraft) => JSON.stringify([draft.source?.uri, draft.source?.upload?.url, draft.edits]);
type Prepared = Awaited<ReturnType<typeof renderClip>> & { signature: string };
type Phase = '' | 'importing' | 'uploading' | 'finishing' | 'publishing' | 'sharing';

function ClipEditor({ uid, initial, onClose }: { uid: string; initial: ClipDraft; onClose: () => void }) {
  const c = useColors();

  const editor = useClipDraft(uid, initial), { draft, change } = editor;
  const [phase, setPhase] = useState<Phase>(''), [progress, setProgress] = useState(0), [error, setError] = useState(''), [prepared, setPrepared] = useState<Prepared | null>(null);
  const task = useRef<AbortController | null>(null), active = useRef(true), busy = useRef(false);
  const available = !!draft.source && sourceExists(draft.source), finished = prepared?.signature === signature(draft) ? prepared : null;
  useEffect(() => { active.current = true; return () => { active.current = false; task.current?.abort(); }; }, []);
  function begin(next: Phase) { if (busy.current) return false; busy.current = true; setPhase(next); setProgress(0); setError(''); return true; }
  function end() { busy.current = false; if (active.current) setPhase(''); }
  async function pick(from: 'files' | 'library') {
    if (!begin('importing')) return;
    try {
      let input: { uri: string; name: string; mimeType?: string; duration?: number; width?: number; height?: number } | null = null;
      if (from === 'files') {
        const result = await DocumentPicker.getDocumentAsync({ type: ['video/*'], multiple: false, copyToCacheDirectory: true });
        const file = !result.canceled ? result.assets[0] : undefined;
        if (file) input = { uri: file.uri, name: file.name, mimeType: file.mimeType };
      } else {
        const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], allowsEditing: false });
        const file = !result.canceled ? result.assets[0] : undefined;
        if (file) input = { uri: file.uri, name: file.fileName || file.uri.split('/').at(-1) || 'clip.mp4', mimeType: file.mimeType, duration: file.duration ? file.duration / 1000 : undefined, width: file.width, height: file.height };
      }
      if (!input || !active.current) return;
      const source = await importClip(uid, draft.id, input);
      const edits = source.duration ? normalizeEdits({}, source.duration) : { start: 0, end: 0, cover: 0, muted: false, aspect: 'original' as const };
      // Save the durable copy even if navigation happened while the system picker was open.
      const next = { ...draft, source, edits, updatedAt: new Date().toISOString() };
      change(() => next);
      await saveDraft(uid, next);
      if (draft.source && draft.source.uri !== source.uri) removeSource(uid, draft.id, draft.source.uri);
      if (active.current) setPrepared(null);
    } catch (error) { if (active.current) setError(readableError(error)); }
    finally { end(); }
  }
  async function prepare() {
    if (!draft.source || !begin('uploading')) return;
    const controller = new AbortController(); task.current = controller;
    try {
      await editor.flush();
      const upload = draft.source.upload ?? await uploadClip(uid, draft.source, controller.signal, value => { if (active.current) setProgress(value); });
      const next: ClipDraft = { ...draft, source: { ...draft.source, upload, duration: upload.duration, width: upload.width, height: upload.height }, edits: normalizeEdits(draft.edits, upload.duration), updatedAt: new Date().toISOString() };
      // Preserve a completed upload before rendering, so a retry doesn’t upload it again.
      change(() => next);
      await saveDraft(uid, next);
      if (!active.current) return;
      setPhase('finishing'); setProgress(0);
      const output = await renderClip(uid, draft.id, upload, next.edits, controller.signal, value => { if (active.current) setProgress(value); });
      if (active.current) setPrepared({ ...output, signature: signature(next) });
    } catch (error) { if (active.current) setError(controller.signal.aborted ? 'Stopped. Your draft is safe. Tap Finish clip to try again.' : readableError(error)); }
    finally { task.current = null; end(); }
  }
  async function publish() {
    if (!finished || !begin('publishing')) return;
    try {
      const latest = await editor.flush(); await publishClip(uid, latest);
      await editor.remove().catch(() => {});
      DeviceEventEmitter.emit(CLIP_PUBLISHED, uid);
      if (active.current) { Alert.alert('Your clip is live', 'It’s now shared with the community on the app and website.'); router.replace('/(tabs)/feed'); }
    } catch (error) { if (active.current) setError(readableError(error)); }
    finally { end(); }
  }
  async function share() {
    if (!finished || !begin('sharing')) return;
    try { await shareFinishedClip(finished.uri); } catch (error) { if (active.current) setError(readableError(error)); } finally { end(); }
  }
  async function close() { try { await editor.flush(); onClose(); } catch (error) { setError(readableError(error)); } }
  return <SafeAreaView edges={['left', 'right', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={100}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 22, gap: 22, paddingBottom: 40 }}>
    <View style={{ gap: 7 }}><Text style={[type.title, { fontSize: 28 }]}>Make it yours.</Text><Text accessibilityLiveRegion="polite" style={[type.small, { color: editor.status.startsWith('Not saved') ? c.danger : c.muted }]}>{editor.status}</Text></View>
    {!available ? <Reveal><View style={{ padding: 24, gap: 17, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: 24 }}><Ionicons name="film-outline" size={36} color={c.gold} /><Text style={type.heading}>{draft.source ? 'Choose the clip again.' : 'Start with a moment.'}</Text><Text style={type.body}>{draft.source ? 'The saved file is no longer on this device.' : 'Choose an exported video from your gallery or Files. MP4, MOV, M4V or WebM · up to 100 MB.'}</Text><Button title="Choose from gallery" disabled={!!phase} onPress={() => { void pick('library'); }} /><Button title="Import from Files" secondary disabled={!!phase} onPress={() => { void pick('files'); }} /><Text style={type.small}>Export your video from CapCut, Alight Motion, After Effects or Premiere first. Editable project files stay in their original app.</Text></View></Reveal> : <>
      <ClipPreview key={draft.source!.uri} source={draft.source!} edits={draft.edits} disabled={!!phase} onEdit={edits => change(previous => ({ ...previous, edits }))} onMetadata={(duration, width, height) => { if (Math.abs((draft.source!.duration ?? 0) - duration) > 0.05 || (width && width !== draft.source!.width) || (height && height !== draft.source!.height) || !draft.edits.end) change(previous => ({ ...previous, source: { ...previous.source!, duration, ...(width ? { width } : {}), ...(height ? { height } : {}) }, edits: normalizeEdits(previous.edits, duration) })); }} />
      <View style={{ gap: 12 }}><Label>FRAME & SOUND</Label><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{(['original', '9:16', '1:1', '16:9'] as ClipAspect[]).map(aspect => <Choice key={aspect} label={aspect === 'original' ? 'Original' : aspect} selected={draft.edits.aspect === aspect} disabled={!!phase} onPress={() => change(previous => ({ ...previous, edits: { ...previous.edits, aspect } }))} />)}</View><Text style={type.small}>New frames crop from the centre. Preview your composition above.</Text><MotionPressable accessibilityRole="switch" aria-checked={!draft.edits.muted} accessibilityLabel="Keep original audio" accessibilityState={{ checked: !draft.edits.muted, disabled: !!phase }} disabled={!!phase} onPress={() => change(previous => ({ ...previous, edits: { ...previous.edits, muted: !previous.edits.muted } }))} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 17, backgroundColor: c.surface, borderRadius: 16, borderWidth: 1, borderColor: c.border }}><Ionicons name={draft.edits.muted ? 'volume-mute-outline' : 'volume-high-outline'} size={23} color={c.gold} /><Text style={[type.body, { color: c.text, flex: 1 }]}>Original sound {draft.edits.muted ? 'off' : 'on'}</Text><Ionicons name={draft.edits.muted ? 'ellipse-outline' : 'checkmark-circle'} size={24} color={draft.edits.muted ? c.dim : c.gold} /></MotionPressable></View>
    </>}
    <View style={{ gap: 8 }}><Field label="Give it a caption" value={draft.caption} onChangeText={caption => change(previous => ({ ...previous, caption }))} editable={!phase} multiline maxLength={500} placeholder="A scene, a thought, a little magic… #YourWorld" style={{ minHeight: 110, textAlignVertical: 'top' }} /><Text style={[type.small, { textAlign: 'right' }]}>{draft.caption.length}/500</Text></View>
    <View style={{ gap: 12 }}><Label>MADE WITH · OPTIONAL</Label><View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{editingApps.map(app => <Choice key={app.value} label={app.label} selected={draft.editingApp === app.value} disabled={!!phase} onPress={() => change(previous => ({ ...previous, editingApp: previous.editingApp === app.value ? null : app.value }))} />)}</View></View>
    {!!phase && <View accessibilityLiveRegion="polite" style={{ gap: 12, backgroundColor: c.raised, borderRadius: 18, padding: 18 }}><View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><ActivityIndicator color={c.gold} /><Text style={[type.body, { color: c.text }]}>{({ importing: 'Opening your clip…', uploading: 'Uploading your source…', finishing: 'Rendering your cut…', publishing: 'Publishing your clip…', sharing: 'Opening the share sheet…' })[phase]}</Text></View>{(phase === 'uploading' || phase === 'finishing') && <><View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: progress }} style={{ height: 4, backgroundColor: c.border, borderRadius: 2 }}><View style={{ height: 4, width: `${progress}%`, backgroundColor: c.gold }} /></View><Text style={type.small}>{progress ? `${progress}%` : 'Preparing…'} · Keep the app open</Text><Button title="Stop for now" secondary onPress={() => task.current?.abort()} /></>}</View>}
    {!!error && <Text accessibilityRole="alert" style={[type.body, { color: c.danger }]}>{error}</Text>}
    {finished && <View style={{ gap: 6, flexDirection: 'row', alignItems: 'center' }}><Ionicons name="checkmark-circle" size={24} color={c.green} /><Text style={[type.body, { color: c.green, flex: 1 }]}>Your {clock(finished.duration)} cut is ready to share.</Text></View>}
    <View style={{ gap: 12 }}>{finished ? <><Button title="Publish to feed" loading={phase === 'publishing'} disabled={!!phase} onPress={() => { void publish(); }} /><Button title="Share / save finished video" secondary disabled={!!phase} onPress={() => { void share(); }} /><Text style={type.small}>Publishing makes this clip public on IleOtaku. Sharing opens your device’s save and sharing options.</Text></> : <><Button title="Finish clip" disabled={!available || !draft.edits.end || !!phase} onPress={() => { void prepare(); }} /><Text style={type.small}>Finishing uploads your source to IleOtaku’s media service and renders your cut as an MP4, up to 1080p. It appears in the feed when you publish.</Text></>}<Button title="Save draft & close" secondary disabled={!!phase} onPress={() => { void close(); }} />{available && <Button title="Replace clip" secondary disabled={!!phase} onPress={() => Alert.alert('Replace this video?', 'Your caption stays. Trim, frame and sound choices will reset.', [{ text: 'Keep clip', style: 'cancel' }, { text: 'Choose another', onPress: () => { void pick('library'); } }])} />}</View>
  </ScrollView></KeyboardAvoidingView></SafeAreaView>;
}

function Choice({ label, selected, disabled, onPress }: { label: string; selected: boolean; disabled: boolean; onPress: () => void }) {
  const c = useColors();

  return <MotionPressable accessibilityState={{ selected, disabled }} disabled={disabled} onPress={onPress} style={{ minHeight: 44, paddingHorizontal: 16, paddingVertical: 11, borderRadius: 14, borderWidth: 1, borderColor: selected ? c.gold : c.border, backgroundColor: selected ? c.gold + '18' : c.surface, opacity: disabled ? 0.45 : 1 }}><Text style={{ color: selected ? c.goldLight : c.muted, fontFamily: selected ? f.semibold : f.body, fontSize: 12 }}>{label}</Text></MotionPressable>;
}
