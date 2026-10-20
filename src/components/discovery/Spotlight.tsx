import { useRef, useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import Animated, { Extrapolation, interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { MotionPressable } from '@/components/Motion';
import { useColors, fonts as f } from '@/lib/theme';
import { safeMediaUrl } from '@/lib/policy';
import { useExperience } from '@/providers/Experience';
import type { PublishedSeries } from '@/shared/webTypes';
function Cover({ work, index, width, offset }: { work: PublishedSeries; index: number; width: number; offset: SharedValue<number> }) {
  const c = useColors();

  const { reducedMotion } = useExperience();
  const animated = useAnimatedStyle(() => {
    const distance = offset.get() / (width + 14) - index;
    return { opacity: interpolate(distance, [-1, 0, 1], [0.7, 1, 0.7], Extrapolation.CLAMP), transform: [{ scale: reducedMotion ? 1 : interpolate(distance, [-1, 0, 1], [0.94, 1, 0.94], Extrapolation.CLAMP) }] };
  });
  return <Animated.View style={[{ width }, animated]}><MotionPressable accessibilityLabel={`Discover ${work.title}, by ${work.authorName}`} onPress={() => router.push({ pathname: '/work/[id]', params: { id: work.id } })} style={{ height: 340, borderRadius: 28, overflow: 'hidden', backgroundColor: c.raised, borderWidth: 1, borderColor: '#615033' }}>
    <Image source={safeMediaUrl(work.coverImage)} contentFit="cover" style={{ position: 'absolute', inset: 0 }} transition={reducedMotion ? 0 : 250} />
    <LinearGradient colors={['#0c0a0710', '#0c0a0740', '#0c0a07f5']} locations={[0, 0.35, 1]} style={{ position: 'absolute', inset: 0 }} />
    <View style={{ padding: 20, flex: 1, justifyContent: 'space-between' }}><View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text style={{ color: c.goldLight, fontFamily: f.semibold, fontSize: 9, letterSpacing: 2, backgroundColor: '#0c0a07bb', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20 }}>{work.isFeatured ? 'IN THE SPOTLIGHT' : 'FIND YOUR NEXT WORLD'}</Text><View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: '#0c0a0788', alignItems: 'center', justifyContent: 'center' }}><Ionicons name="sparkles" color={c.goldLight} size={16} /></View></View>
      <View style={{ gap: 9 }}><Text style={{ color: c.goldLight, fontFamily: f.semibold, fontSize: 10, letterSpacing: 1 }}>{(work.genres ?? []).slice(0, 2).join('  ·  ').toUpperCase() || (work.format === 'prose' ? 'STORY' : 'COMIC')}</Text><Text style={{ color: c.text, fontFamily: f.title, fontSize: 28, lineHeight: 32 }} numberOfLines={2}>{work.title}</Text><Text style={{ color: '#d9cdbb', fontFamily: f.body, fontSize: 12 }} numberOfLines={1}>By {work.authorName}</Text><View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}><View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: c.gold, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="arrow-forward" color={c.bg} size={19} /></View><Text style={{ color: c.text, fontFamily: f.semibold, fontSize: 12 }}>Enter this world</Text><Text style={{ marginLeft: 'auto', color: '#d9cdbb', fontFamily: f.body, fontSize: 10 }}>{work.chapterCount ?? 0} chapters</Text></View></View>
    </View>
  </MotionPressable></Animated.View>;
}
export function Spotlight({ works, width }: { works: PublishedSeries[]; width: number }) {
  const c = useColors();

  const [active, setActive] = useState(0);
  const list = useRef<FlatList<PublishedSeries>>(null);
  const offset = useSharedValue(0), { haptic, reducedMotion } = useExperience();
  const cardWidth = Math.min(width - 16, 600), interval = cardWidth + 14;
  const scroll = useAnimatedScrollHandler(event => { offset.set(event.contentOffset.x); });
  if (!works.length) return null;
  return <View style={{ gap: 13 }}><Animated.FlatList ref={list} data={works} horizontal showsHorizontalScrollIndicator={false} snapToInterval={interval} decelerationRate="fast" scrollEventThrottle={16} onScroll={scroll} onMomentumScrollEnd={e => { setActive(Math.max(0, Math.min(works.length - 1, Math.round(e.nativeEvent.contentOffset.x / interval)))); haptic(); }} keyExtractor={item => item.id} ItemSeparatorComponent={() => <View style={{ width: 14 }} />} contentContainerStyle={{ paddingRight: Math.max(16, width - cardWidth) }} renderItem={({ item, index }) => <Cover work={item} width={cardWidth} index={index} offset={offset} />} />
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, justifyContent: 'center' }}>{works.map((work, i) => <MotionPressable key={work.id} accessibilityLabel={`Spotlight ${i + 1}: ${work.title}`} accessibilityState={{ selected: active === i }} onPress={() => { list.current?.scrollToOffset({ offset: i * interval, animated: !reducedMotion }); setActive(i); }} style={{ minWidth: 32, minHeight: 32, justifyContent: 'center', alignItems: 'center' }}><View style={{ width: active === i ? 24 : 5, height: 5, borderRadius: 5, backgroundColor: active === i ? c.gold : c.border }} /></MotionPressable>)}</View>
  </View>;
}
