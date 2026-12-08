import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition, ReduceMotion, ZoomIn, ZoomOut, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSession } from '@/providers/Session';
import { hasPlatinum } from '@/lib/accountPreferences';
import { uploadMessageAttachment } from '@/lib/messageMedia';
import { MAX_PACK_STICKERS, myStickerPacks, ownedStickerPacks, removeStickerPack, stickerFileProblem, submitStickerPack } from '@/lib/stickers';
import { readableError } from '@/lib/policy';
import { useColors, fonts as f } from '@/lib/theme';
import { Busy, Button, Label, Notice, type } from '@/components/ui';
import { MotionPressable, Reveal } from '@/components/Motion';
import type { StickerItem, StickerPack } from '@/shared/webTypes';

type Tab = 'mine' | 'make';
type Picked = { uri: string; mimeType: string; name: string };

function Tabs({ tab, set, canMake }: { tab: Tab; set: (t: Tab) => void; canMake: boolean }) {
  const c = useColors(), { width } = useWindowDimensions(), half = (Math.min(width, 520) - 44) / 2, x = useSharedValue(tab === 'mine' ? 0 : half);
  useEffect(() => { x.value = withSpring(tab === 'mine' ? 0 : half, { damping: 18, stiffness: 180 }); }, [half, tab, x]);
  const bar = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return <View style={{ flexDirection: 'row', borderRadius: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, padding: 4 }}>
    <Animated.View style={[{ position: 'absolute', top: 4, left: 4, bottom: 4, width: half - 4, borderRadius: 12, backgroundColor: `${c.gold}26`, borderWidth: 1, borderColor: c.gold }, bar]} />
    {(['mine', 'make'] as const).map(t => <MotionPressable key={t} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} onPress={() => set(t)} style={{ flex: 1, paddingVertical: 11, alignItems: 'center' }}>
      <Text style={{ fontFamily: f.semibold, fontSize: 13, color: tab === t ? c.text : c.muted }}>{t === 'mine' ? 'My collection' : canMake ? 'Make a pack' : 'Make a pack 💎'}</Text>
    </MotionPressable>)}
  </View>;
}

function Collection({ uid }: { uid: string }) {
  const c = useColors(), { width } = useWindowDimensions(), cell = (Math.min(width, 520) - 44 - 36 - 30) / 4;
  const [rows, setRows] = useState<{ pack: StickerPack; stickers: StickerItem[] }[] | null>(null);
  useFocusEffect(useCallback(() => { let live = true; ownedStickerPacks(uid).then(r => { if (live) setRows(r); }).catch(() => { if (live) setRows([]); }); return () => { live = false; }; }, [uid]));
  const remove = (pack: StickerPack) => Alert.alert(`Remove ${pack.name}?`, 'It leaves your collection. You can add it again from the store any time.', [
    { text: 'Keep it', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: () => { void removeStickerPack(uid, pack.id).then(() => setRows(prev => prev?.filter(r => r.pack.id !== pack.id) ?? null)).catch(e => Alert.alert('Couldn’t remove this pack', readableError(e))); } },
  ]);
  if (!rows) return <Busy />;
  if (rows.length === 0) return <View style={{ gap: 14, alignItems: 'center', paddingVertical: 30 }}><Text style={{ fontSize: 46 }}>🫧</Text><Text style={[type.body, { textAlign: 'center' }]}>You haven’t added any sticker packs yet.</Text><Button title="Open the sticker store" onPress={() => router.push('/stickers')} /></View>;
  return <View style={{ gap: 14 }}>{rows.map(({ pack, stickers }, i) => <Animated.View key={pack.id} entering={FadeInDown.delay(i * 60).springify().damping(16).reduceMotion(ReduceMotion.System)} exiting={ZoomOut} layout={LinearTransition.springify()} style={{ padding: 16, borderRadius: 22, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, gap: 12 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Image source={{ uri: pack.coverStickerUrl }} style={{ width: 44, height: 44 }} contentFit="contain" />
      <View style={{ flex: 1 }}><Text style={{ fontFamily: f.semibold, color: c.text, fontSize: 15 }}>{pack.name}</Text><Text style={type.small}>{pack.artist || pack.creatorName || 'IleOtaku'} · {stickers.length} sticker{stickers.length === 1 ? '' : 's'}</Text></View>
      <MotionPressable accessibilityRole="button" accessibilityLabel={`Remove ${pack.name}`} onPress={() => remove(pack)} style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: c.raised }}><Ionicons name="trash-outline" size={18} color={c.danger} /></MotionPressable>
    </View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{stickers.slice(0, 12).map(s => <Image key={s.id} source={{ uri: s.url }} style={{ width: cell, height: cell }} contentFit="contain" />)}</View>
  </Animated.View>)}</View>;
}

function Maker({ uid, creatorName }: { uid: string; creatorName: string }) {
  const c = useColors(), { width } = useWindowDimensions(), cell = (Math.min(width, 520) - 44 - 30) / 4;
  const [name, setName] = useState(''), [description, setDescription] = useState(''), [files, setFiles] = useState<Picked[]>([]);
  const [busy, setBusy] = useState(false), [progress, setProgress] = useState(0), [mine, setMine] = useState<StickerPack[]>([]);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  const reload = useCallback(() => { void myStickerPacks(uid).then(setMine).catch(() => setMine([])); }, [uid]);
  useFocusEffect(reload);
  const pick = async () => {
    const room = MAX_PACK_STICKERS - files.length;
    if (room <= 0) { Alert.alert('That’s a full pack', `A pack can have at most ${MAX_PACK_STICKERS} stickers.`); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: room, quality: 1, allowsEditing: false });
    if (result.canceled) return;
    const ok: Picked[] = [], problems: string[] = [];
    for (const a of result.assets.slice(0, room)) {
      const problem = stickerFileProblem({ uri: a.uri, mimeType: a.mimeType, fileSize: a.fileSize });
      if (problem) problems.push(problem); else ok.push({ uri: a.uri, mimeType: 'image/png', name: a.fileName || `sticker-${Date.now()}.png` });
    }
    if (problems.length) Alert.alert(`${problems.length} couldn’t be added`, [...new Set(problems)].join('\n'));
    setFiles(prev => [...prev, ...ok]);
  };
  const send = async () => {
    if (name.trim().length < 2) { Alert.alert('Name your pack', 'Give it a name people will remember.'); return; }
    if (!files.length) { Alert.alert('Add some stickers', 'Pick at least one PNG.'); return; }
    setBusy(true); setProgress(0);
    const controller = new AbortController(); abort.current = controller;
    try {
      const urls: string[] = [];
      for (const [i, file] of files.entries()) {
        const uploaded = await uploadMessageAttachment(uid, 'stickers', { uri: file.uri, name: file.name, mimeType: file.mimeType, kind: 'image' }, false, controller.signal, p => setProgress(Math.round(((i + p / 100) / files.length) * 100)));
        if (uploaded.mediaUrl) urls.push(uploaded.mediaUrl);
      }
      await submitStickerPack(uid, creatorName, { name, description, stickerUrls: urls });
      Alert.alert('Sent for review', 'We’ll put it in the store once it’s checked.');
      setName(''); setDescription(''); setFiles([]); reload();
    } catch (e) { if (!controller.signal.aborted) Alert.alert('Couldn’t send this pack', readableError(e)); }
    finally { setBusy(false); abort.current = null; }
  };
  const input = { color: c.text, fontFamily: f.body, fontSize: 15, borderRadius: 14, borderWidth: 1, borderColor: c.border, padding: 13, backgroundColor: c.bg } as const;
  return <View style={{ gap: 16 }}>
    <Text style={type.body}>Upload up to {MAX_PACK_STICKERS} transparent PNG stickers (under 1 MB each). Packs are free to add while stickers are free, and each one is checked before it goes in the store.</Text>
    <TextInput value={name} onChangeText={setName} maxLength={40} placeholder="Pack name" placeholderTextColor={c.dim} accessibilityLabel="Pack name" style={input} />
    <TextInput value={description} onChangeText={setDescription} maxLength={160} multiline placeholder="What’s in it? (optional)" placeholderTextColor={c.dim} accessibilityLabel="Pack description" style={[input, { minHeight: 74, textAlignVertical: 'top' }]} />
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {files.map((file, i) => <Animated.View key={file.uri} entering={ZoomIn.springify().damping(12)} exiting={ZoomOut} layout={LinearTransition.springify()} style={{ width: cell, height: cell, borderRadius: 14, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
        <Image source={{ uri: file.uri }} style={{ flex: 1 }} contentFit="contain" />
        {!busy ? <MotionPressable accessibilityRole="button" accessibilityLabel={`Remove sticker ${i + 1}`} onPress={() => setFiles(prev => prev.filter(x => x.uri !== file.uri))} style={{ position: 'absolute', top: -6, right: -6, width: 22, height: 22, borderRadius: 11, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="close" size={14} color={c.text} /></MotionPressable> : null}
        {i === 0 ? <Text style={{ position: 'absolute', bottom: 4, left: 6, fontFamily: f.semibold, fontSize: 9, color: c.gold }}>COVER</Text> : null}
      </Animated.View>)}
      {files.length < MAX_PACK_STICKERS && !busy ? <MotionPressable accessibilityRole="button" accessibilityLabel="Add stickers" onPress={() => { void pick(); }} style={{ width: cell, height: cell, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: c.gold, alignItems: 'center', justifyContent: 'center', gap: 4 }}><Ionicons name="add" size={24} color={c.gold} /><Text style={[type.small, { fontSize: 10 }]}>{files.length}/{MAX_PACK_STICKERS}</Text></MotionPressable> : null}
    </View>
    {busy ? <Animated.View entering={FadeIn} style={{ gap: 6 }}><Text style={type.small}>Uploading… {progress}%</Text><View style={{ height: 6, borderRadius: 3, backgroundColor: c.raised, overflow: 'hidden' }}><View style={{ height: 6, width: `${progress}%`, backgroundColor: c.gold }} /></View></Animated.View> : null}
    <Button title="Send for review" loading={busy} disabled={!files.length} onPress={() => { void send(); }} />
    {busy ? <Button secondary title="Cancel upload" onPress={() => abort.current?.abort()} /> : null}
    {mine.length ? <View style={{ gap: 10 }}><Text style={type.heading}>Packs you made</Text>{mine.map(p => {
      const tone = p.status === 'approved' ? c.green : p.status === 'rejected' ? c.danger : c.muted;
      return <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
        <Image source={{ uri: p.coverStickerUrl }} style={{ width: 38, height: 38 }} contentFit="contain" />
        <View style={{ flex: 1 }}><Text style={{ fontFamily: f.semibold, color: c.text }}>{p.name}</Text><Text style={type.small}>{p.stickerCount} stickers{p.status === 'approved' ? ` · added ${(p.downloads ?? 0).toLocaleString()} times` : ''}</Text></View>
        <Text style={{ fontFamily: f.semibold, fontSize: 10, letterSpacing: 1, color: tone }}>{p.status === 'approved' ? 'IN THE STORE' : p.status === 'rejected' ? 'NOT APPROVED' : 'IN REVIEW'}</Text>
      </View>;
    })}</View> : null}
  </View>;
}

/** Your sticker packs, and (for Platinum members) a place to make your own. */
export default function MyStickers() {
  const c = useColors(), { user, profile } = useSession(), [tab, setTab] = useState<Tab>('mine');
  if (!user || !profile) return <Notice title="Sign in to see your stickers." action="Step inside" onAction={() => router.push('/auth')} />;
  const canMake = hasPlatinum(profile) || !!profile.isAdmin;
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 22, gap: 18, paddingBottom: 90 }}>
    <Reveal><Label>MY STICKERS</Label></Reveal>
    <Tabs tab={tab} set={setTab} canMake={canMake} />
    {tab === 'mine' ? <Collection uid={user.uid} /> : canMake ? <Maker uid={user.uid} creatorName={profile.displayName || 'Creator'} /> : <View style={{ gap: 12, padding: 18, borderRadius: 22, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
      <Text style={type.heading}>Make your own stickers</Text>
      <Text style={type.body}>Platinum and Oba members can upload sticker packs for everyone to use.</Text>
      <Button title="See Platinum" onPress={() => router.push('/pricing')} />
    </View>}
  </ScrollView>;
}
