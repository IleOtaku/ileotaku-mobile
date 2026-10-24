import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect } from 'expo-router';
import { useSession } from '@/providers/Session';
import { useLoad } from '@/hooks/useLoad';
import { addStickerPack, myStickerPacks, stickerStore, submitStickerPack } from '@/lib/stickers';
import { hasPlatinum } from '@/lib/accountPreferences';
import { readableError, safeMediaUrl } from '@/lib/policy';
import { storeDistribution } from '@/lib/distribution';
import { uploadMessageAttachment } from '@/lib/messageMedia';
import { useColors } from '@/lib/theme';
import { FilterBar } from '@/components/FilterBar';
import { FilterChip } from '@/components/FilterChip';
import { Button, Busy, Field, Label, Notice, type } from '@/components/ui';
import type { StickerPack } from '@/shared/webTypes';
export default function Stickers() {
  const { user } = useSession();
  return <StickerStore key={user?.uid ?? 'guest'} />;
}
function StickerStore() {
  const { user, profile } = useSession(), c = useColors(), [filter, setFilter] = useState('All'), [revision, setRevision] = useState(0), [busy, setBusy] = useState(''), lock = useRef(false);
  const load = useLoad(async () => { const [store, mine] = await Promise.all([stickerStore(user?.uid), user ? myStickerPacks(user.uid) : Promise.resolve([])]); return { store, mine }; }, `${user?.uid}:${revision}`);
  useFocusEffect(useCallback(() => { setRevision(n => n + 1); }, []));
  async function add(pack: StickerPack) {
    if (!user) { router.push('/auth'); return; }
    if (lock.current) return;
    lock.current = true; setBusy(pack.id);
    try { await addStickerPack(user.uid, pack.id); setRevision(n => n + 1); }
    catch (e) { Alert.alert('Couldn’t add pack', readableError(e)); } finally { lock.current = false; setBusy(''); }
  }
  return <ScrollView contentContainerStyle={{ padding: 24, gap: 20, paddingBottom: 70 }}><Label>MORE WAYS TO SAY IT</Label><Text style={type.title}>Your sticker shelf.</Text><Text style={type.body}>The packs you own on the web are here too. Balance: {profile?.coins ?? 0} coins.</Text><FilterBar>{['All', 'Free', 'Premium', 'Owned', 'Create'].map(item => <FilterChip key={item} label={item} selected={filter === item} onPress={() => setFilter(item)} />)}</FilterBar>{filter === 'Create' ? user && hasPlatinum(profile) ? <><StickerCreator uid={user.uid} done={() => setRevision(n => n + 1)} />{load.data?.mine.map(pack => <View key={pack.id} style={{ gap: 6 }}><Text style={type.heading}>{pack.name}</Text><Text style={type.small}>{pack.status || 'Pending'} · {pack.stickerCount} stickers</Text></View>)}</> : <Notice title="Create your own stickers" detail="Platinum members can submit packs for review." action={user ? 'Explore Platinum' : 'Sign in'} onAction={() => router.push(user ? '/pricing' : '/auth')} /> : load.loading ? <Busy /> : load.error ? <Notice title="Sticker store couldn’t load" detail={load.error} action="Retry" onAction={load.reload} /> : <>{load.data?.store.filter(({ pack, owned }) => filter === 'Owned' ? owned : filter === 'Free' ? pack.price === 0 : filter === 'Premium' ? pack.price > 0 : true).map(({ pack, owned }) => <View key={pack.id} style={{ gap: 12, padding: 18, borderRadius: 20, backgroundColor: c.surface }}><View style={{ flexDirection: 'row', gap: 8 }}>{(pack.previewUrls ?? [pack.coverStickerUrl]).slice(0, 3).map((url, i) => <Image key={i} source={safeMediaUrl(url)} contentFit="contain" style={{ width: 72, height: 72 }} />)}</View><Text style={type.heading}>{pack.name}</Text><Text style={type.small}>By {pack.artist} · {pack.stickerCount} stickers</Text><Text style={type.body}>{pack.description}</Text><Button title={owned ? 'Added ✓' : pack.price ? `Add for ${pack.price} coins` : 'Add free pack'} disabled={owned || !!busy || (storeDistribution && pack.price > 0)} loading={busy === pack.id} onPress={() => { if (!user || !pack.price) void add(pack); else Alert.alert('Add sticker pack?', `${pack.name} costs ${pack.price} coins.`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Buy pack', onPress: () => { void add(pack); } }]); }} /></View>)}{!load.data?.store.length && <Text style={type.small}>New packs will appear here when they’re published.</Text>}</>}</ScrollView>;
}
function StickerCreator({ uid, done }: { uid: string; done: () => void }) {
  const [name, setName] = useState(''), [description, setDescription] = useState(''), [price, setPrice] = useState('0'), [assets, setAssets] = useState<ImagePicker.ImagePickerAsset[]>([]), [busy, setBusy] = useState(false), [progress, setProgress] = useState('');
  const task = useRef<AbortController | null>(null), uploaded = useRef<string[]>([]), lock = useRef(false);
  useEffect(() => () => task.current?.abort(), []);
  async function pick() {
    try { const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 24, quality: 1 }); if (!result.canceled) { setAssets(result.assets.slice(0, 24)); uploaded.current = []; } }
    catch (e) { Alert.alert('Couldn’t open photos', readableError(e)); }
  }
  async function submit() {
    if (lock.current) return;
    lock.current = true; setBusy(true); const controller = new AbortController(); task.current = controller;
    try {
      for (let i = uploaded.current.length; i < assets.length; i++) {
        const asset = assets[i]!; setProgress(`Uploading sticker ${i + 1} of ${assets.length}`);
        const media = await uploadMessageAttachment(uid, 'stickers', { uri: asset.uri, name: asset.fileName || `sticker-${i}.png`, mimeType: asset.mimeType || 'image/png', kind: 'image' }, false, controller.signal, () => {});
        if (!media.mediaUrl) throw Error('The upload was not confirmed.'); uploaded.current.push(media.mediaUrl);
      }
      controller.signal.throwIfAborted(); setProgress('Submitting for review…');
      await submitStickerPack(uid, name, description, Number(price), uploaded.current);
      setName(''); setDescription(''); setAssets([]); uploaded.current = []; done(); Alert.alert('Pack submitted', 'Your stickers will appear in the store after approval.');
    } catch (e) { if (!controller.signal.aborted) Alert.alert('Couldn’t submit your pack', readableError(e)); }
    finally { lock.current = false; setBusy(false); task.current = null; }
  }
  return <View style={{ gap: 14 }}><Text style={type.heading}>Make a sticker pack</Text><Field label="Pack name" value={name} onChangeText={setName} maxLength={60} editable={!busy} /><Field label="Description" value={description} onChangeText={setDescription} maxLength={500} multiline editable={!busy} /><Field label="Coin price (0 for free)" value={price} onChangeText={setPrice} keyboardType="number-pad" editable={!busy} /><Button secondary title={`Choose stickers · ${assets.length}/24`} disabled={busy} onPress={() => { void pick(); }} /><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{assets.map(asset => <Image key={asset.uri} source={asset.uri} style={{ width: 64, height: 64 }} contentFit="contain" />)}</View><Button title="Submit for review" loading={busy} disabled={!name.trim() || !assets.length || !Number.isInteger(Number(price)) || Number(price) < 0} onPress={() => { void submit(); }} />{busy && <Text style={type.small}>{progress}</Text>}</View>;
}
