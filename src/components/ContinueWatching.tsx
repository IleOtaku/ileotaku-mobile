import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { continueWatching, seriesByCreator, type ContinueSeriesItem, type ShortSeries } from '@/lib/shortSeries';
import { useColors, fonts as f } from '@/lib/theme';
import { MotionPressable } from './Motion';
import { openSeries, SeriesSheet } from './SeriesSheet';
import { Label } from './ui';

/** "Continue <series> · Part N" on the AI Shorts tab (web ContinueWatching chip). Resume is server-side, so it follows you across devices. */
export function ContinueWatchingChip({ uid }: { uid: string | undefined }) {
  const c = useColors(), [state, setState] = useState<{ uid: string; items: ContinueSeriesItem[] } | null>(null);
  useEffect(() => {
    if (!uid) return;
    let alive = true;
    void continueWatching().then(items => { if (alive) setState({ uid, items }); }).catch(() => { if (alive) setState({ uid, items: [] }); });
    return () => { alive = false; };
  }, [uid]);
  const first = uid && state?.uid === uid ? state.items[0] : undefined;
  if (!first) return null;
  return <MotionPressable accessibilityLabel={`Continue ${first.title}, part ${first.nextPart}${first.newParts ? `, ${first.newParts} new` : ''}`} onPress={() => openSeries(first.seriesId, first.nextPart)} style={{ alignSelf: 'center', maxWidth: '86%', flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4, paddingLeft: 4, paddingRight: 12, borderRadius: 20, backgroundColor: '#000c', borderWidth: 1, borderColor: '#e0a95a55' }}>
    <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: c.gold, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="play" size={12} color="#000" /></View>
    <Text numberOfLines={1} style={{ flexShrink: 1, color: '#fff', fontFamily: f.body, fontSize: 11 }}>Continue <Text style={{ fontFamily: f.semibold }}>{first.title}</Text> · Part {first.nextPart}</Text>
    {first.newParts > 0 && <Text style={{ color: '#fff', fontFamily: f.semibold, fontSize: 9, backgroundColor: '#c8643c', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 8, overflow: 'hidden' }}>{first.newParts} NEW</Text>}
  </MotionPressable>;
}

/** A creator's AI Shorts series on their profile (web ProfileSeriesShelf). */
export function SeriesShelf({ uid }: { uid: string }) {
  const c = useColors(), [series, setSeries] = useState<{ uid: string; list: ShortSeries[] } | null>(null), [open, setOpen] = useState('');
  useEffect(() => {
    let alive = true;
    void seriesByCreator(uid).then(list => { if (alive) setSeries({ uid, list: list.filter(item => item.partCount > 0) }); }).catch(() => { if (alive) setSeries({ uid, list: [] }); });
    return () => { alive = false; };
  }, [uid]);
  const list = series?.uid === uid ? series.list : [];
  if (!list.length) return null;
  return <View style={{ gap: 10 }}>
    <Label>Series</Label>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
      {list.map(item => <MotionPressable key={item.id} accessibilityLabel={`${item.title}, ${item.partCount} ${item.partCount === 1 ? 'part' : 'parts'}`} onPress={() => setOpen(item.id)} style={{ width: 112, gap: 6 }}>
        <View style={{ width: 112, height: 150, borderRadius: 14, overflow: 'hidden', backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>{item.coverUrl ? <Image source={item.coverUrl} style={{ width: '100%', height: '100%' }} contentFit="cover" /> : <Ionicons name="albums-outline" size={26} color={c.muted} />}<Text style={{ position: 'absolute', bottom: 6, left: 6, color: '#fff', fontFamily: f.semibold, fontSize: 10, backgroundColor: '#000a', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8, overflow: 'hidden' }}>{item.partCount} {item.partCount === 1 ? 'part' : 'parts'}{item.complete ? ' · Complete' : ''}</Text></View>
        <Text numberOfLines={2} style={{ color: c.text, fontFamily: f.semibold, fontSize: 12 }}>{item.title}</Text>
      </MotionPressable>)}
    </ScrollView>
    {!!open && <SeriesSheet seriesId={open} close={() => setOpen('')} />}
  </View>;
}
