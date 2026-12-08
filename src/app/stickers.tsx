import { useCallback, useEffect, useState } from 'react';
import { Alert, Modal, Pressable, RefreshControl, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import Animated, { FadeInDown, ReduceMotion, SlideInDown, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useSession } from '@/providers/Session';
import { useExperience } from '@/providers/Experience';
import { addStickerPack, packStickers, STICKERS_FREE, stickerPackPrice, stickerStore } from '@/lib/stickers';
import { readableError, safeMediaUrl } from '@/lib/policy';
import { useColors, fonts as f } from '@/lib/theme';
import { Busy, Button, Label, Notice, type } from '@/components/ui';
import { MotionPressable, Reveal } from '@/components/Motion';
import type { StickerItem, StickerPack } from '@/shared/webTypes';

/** The sticker store: browse packs, peek inside, and add them to your DM sticker picker. */
export default function Stickers() {
  const c = useColors(), { user } = useSession(), { width } = useWindowDimensions();
  const [data, setData] = useState<{ packs: StickerPack[]; owned: Set<string> } | null>(null), [error, setError] = useState(''), [refreshing, setRefreshing] = useState(false);
  const [open, setOpen] = useState<StickerPack | null>(null);
  const uid = user?.uid;
  const refresh = useCallback(async () => {
    try { setData(await stickerStore(uid)); setError(''); } catch (e) { setError(readableError(e)); }
  }, [uid]);
  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));
  if (error && !data) return <Notice title="The sticker store couldn’t open." detail={error} action="Try again" onAction={() => { void refresh(); }} />;
  if (!data) return <Busy />;
  const card = (width - 24 * 2 - 14) / 2;
  return <>
    <ScrollView contentContainerStyle={{ padding: 24, gap: 20, paddingBottom: 80 }} refreshControl={<RefreshControl tintColor={c.gold} refreshing={refreshing} onRefresh={() => { setRefreshing(true); void refresh().finally(() => setRefreshing(false)); }} />}>
      <Reveal><Label>STICKERS</Label><Text style={[type.title, { marginTop: 10 }]}>Say it with a sticker<Text style={{ color: c.gold }}>.</Text></Text><Text style={[type.body, { marginTop: 8 }]}>{STICKERS_FREE ? 'Every pack is free right now. ' : ''}Packs you add show up in your messages and comments.</Text></Reveal>
      <Button secondary title="My stickers & make a pack" onPress={() => router.push('/my-stickers')} />
      {data.packs.length === 0 && <Text style={type.body}>No sticker packs yet.</Text>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
        {data.packs.map((pack, i) => <Animated.View key={pack.id} entering={FadeInDown.delay(Math.min(i, 10) * 60).springify().damping(16).reduceMotion(ReduceMotion.System)}>
          <MotionPressable accessibilityLabel={`Open ${pack.name}`} onPress={() => setOpen(pack)} style={{ width: card, padding: 14, gap: 10, borderRadius: 22, backgroundColor: c.surface, borderWidth: 1, borderColor: data.owned.has(pack.id) ? `${c.green}88` : c.border }}>
            <View style={{ height: card - 28, borderRadius: 16, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' }}>
              {safeMediaUrl(pack.coverStickerUrl) ? <Image source={safeMediaUrl(pack.coverStickerUrl)} contentFit="contain" style={{ width: '78%', height: '78%' }} /> : <Text style={{ fontSize: 48 }}>✨</Text>}
            </View>
            <Text style={{ color: c.text, fontFamily: f.title, fontSize: 14 }} numberOfLines={1}>{pack.name}</Text>
            <Text style={type.small} numberOfLines={1}>{pack.stickerCount ?? 0} stickers · {pack.isOfficial ? 'Official' : pack.creatorName || pack.artist}</Text>
            <Text style={{ color: data.owned.has(pack.id) ? c.green : c.goldLight, fontFamily: f.semibold, fontSize: 11 }}>{data.owned.has(pack.id) ? '✓ Added' : stickerPackPrice(pack) ? `🪙 ${stickerPackPrice(pack)}` : 'Free'}</Text>
          </MotionPressable>
        </Animated.View>)}
      </View>
    </ScrollView>
    {open && <PackSheet pack={open} owned={data.owned.has(open.id)} signedIn={!!uid} close={() => setOpen(null)} added={() => { setData(d => d ? { ...d, owned: new Set([...d.owned, open.id]) } : d); }} />}
  </>;
}

function PackSheet({ pack, owned, signedIn, close, added }: { pack: StickerPack; owned: boolean; signedIn: boolean; close: () => void; added: () => void }) {
  const c = useColors(), { haptic, reducedMotion } = useExperience(), { width } = useWindowDimensions();
  const [stickers, setStickers] = useState<StickerItem[] | null>(null), [busy, setBusy] = useState(false);
  const pop = useSharedValue(1);
  useEffect(() => { let live = true; void packStickers(pack.id).then(s => { if (live) setStickers(s); }).catch(() => { if (live) setStickers([]); }); return () => { live = false; }; }, [pack.id]);
  // When added, the pack does a little 3D flip of joy.
  const flip = useAnimatedStyle(() => ({ transform: [{ perspective: 600 }, { rotateY: `${(1 - pop.get()) * 360}deg` }, { scale: 0.9 + pop.get() * 0.1 }] }));
  async function add() {
    if (!signedIn) { close(); router.push('/auth'); return; }
    setBusy(true);
    try {
      await addStickerPack(pack.id); haptic('success'); added();
      if (!reducedMotion) pop.set(withSequence(withTiming(0, { duration: 0 }), withSpring(1, { damping: 11, stiffness: 120 })));
    } catch (e) { Alert.alert('Couldn’t add this pack', readableError(e)); } finally { setBusy(false); }
  }
  const tile = (width - 48 - 30) / 4;
  return <Modal transparent visible animationType="fade" statusBarTranslucent onRequestClose={close}>
    <Pressable accessibilityLabel="Close" onPress={close} style={{ flex: 1, backgroundColor: '#000a', justifyContent: 'flex-end' }}>
      <Animated.View entering={SlideInDown.springify().damping(18).reduceMotion(ReduceMotion.System)} onStartShouldSetResponder={() => true} style={{ backgroundColor: c.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24, gap: 16, maxHeight: '82%' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Animated.View style={[{ width: 64, height: 64, borderRadius: 16, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }, flip]}>{safeMediaUrl(pack.coverStickerUrl) ? <Image source={safeMediaUrl(pack.coverStickerUrl)} contentFit="contain" style={{ width: 52, height: 52 }} /> : <Text style={{ fontSize: 30 }}>✨</Text>}</Animated.View>
          <View style={{ flex: 1, gap: 3 }}><Text style={type.heading} numberOfLines={1}>{pack.name}</Text><Text style={type.small} numberOfLines={2}>{pack.description || `By ${pack.creatorName || pack.artist}`}</Text></View>
        </View>
        <ScrollView contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {stickers === null ? <Busy /> : stickers.map((s, i) => <Animated.View key={s.id} entering={FadeInDown.delay(Math.min(i, 16) * 25).reduceMotion(ReduceMotion.System)} style={{ width: tile, height: tile, borderRadius: 14, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>{safeMediaUrl(s.url) && <Image source={safeMediaUrl(s.url)} contentFit="contain" style={{ width: tile * 0.82, height: tile * 0.82 }} />}</Animated.View>)}
        </ScrollView>
        <Button title={owned ? '✓ In your sticker picker' : stickerPackPrice(pack) ? `Add for 🪙 ${stickerPackPrice(pack)}` : 'Add pack · Free'} disabled={owned} loading={busy} onPress={() => { void add(); }} />
      </Animated.View>
    </Pressable>
  </Modal>;
}
