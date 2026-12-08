import { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { safeMediaUrl } from '@/lib/policy';
import { useColors, fonts as f } from '@/lib/theme';
import { useExperience } from '@/providers/Experience';
import type { AnimationSeries } from '@/shared/animationTypes';
import { MotionPressable } from '../Motion';

const SLIDE_MS = 6000;
const SOURCE: Record<AnimationSeries['source'], string> = { creator: 'ILEOTAKU ORIGINAL', open_license: 'OPEN ANIMATION', official_external: 'OFFICIAL STREAM' };

/**
 * The screening room's marquee: posters slowly push in (Ken Burns), the slide advances on its own
 * with a filling progress bar, and a swipe takes over at any time.
 */
export function ScreeningHero({ series, width }: { series: AnimationSeries[]; width: number }) {
  const c = useColors(), { reducedMotion } = useExperience();
  const slides = series.slice(0, 6), height = Math.round(width * 1.15);
  const [index, setIndex] = useState(0), scroller = useRef<ScrollViewInstance>(null), touching = useRef(false);
  const fill = useSharedValue(0), zoom = useSharedValue(1);
  useEffect(() => {
    if (slides.length < 2 || reducedMotion) return;
    fill.set(0); zoom.set(1);
    fill.set(withTiming(1, { duration: SLIDE_MS, easing: Easing.linear }));
    zoom.set(withTiming(1.12, { duration: SLIDE_MS + 800, easing: Easing.out(Easing.quad) }));
    const timer = setTimeout(() => {
      if (touching.current) return;
      const next = (index + 1) % slides.length;
      scroller.current?.scrollTo({ x: next * width, animated: true });
      setIndex(next);
    }, SLIDE_MS);
    return () => { clearTimeout(timer); cancelAnimation(fill); cancelAnimation(zoom); };
  }, [fill, index, reducedMotion, slides.length, width, zoom]);
  const bar = useAnimatedStyle(() => ({ width: `${fill.get() * 100}%` }));
  const kenBurns = useAnimatedStyle(() => ({ transform: [{ scale: zoom.get() }] }));
  if (!slides.length) return null;
  const settle = (e: NativeSyntheticEvent<NativeScrollEvent>) => { touching.current = false; const next = Math.round(e.nativeEvent.contentOffset.x / width); if (next !== index) setIndex(next); };
  return <View style={{ marginHorizontal: -24, marginTop: -24, height }}>
    <ScrollView ref={scroller} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onScrollBeginDrag={() => { touching.current = true; }} onMomentumScrollEnd={settle}>
      {slides.map((item, i) => <MotionPressable key={item.id} feedback={false} accessibilityLabel={`Watch ${item.title}`} onPress={() => router.push({ pathname: '/animation/[id]', params: { id: item.id } })} style={{ width, height, overflow: 'hidden', backgroundColor: c.surface }}>
        <Animated.View style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }, i === index ? kenBurns : null]}><Image source={safeMediaUrl(item.posterUrl)} contentFit="cover" style={{ width: '100%', height: '100%' }} transition={reducedMotion ? 0 : 300} /></Animated.View>
        <LinearGradient pointerEvents="none" colors={['#0c0a0766', 'transparent', '#0c0a07cc', c.bg]} locations={[0, 0.3, 0.75, 1]} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
        <View style={{ position: 'absolute', left: 24, right: 24, bottom: 34, gap: 10 }}>
          <Text style={{ color: c.goldLight, fontFamily: f.semibold, fontSize: 10, letterSpacing: 2 }}>{SOURCE[item.source]}</Text>
          <Text style={{ color: c.text, fontFamily: f.title, fontSize: 32, lineHeight: 38, textShadowColor: '#000', textShadowRadius: 12 }} numberOfLines={2}>{item.title}</Text>
          <Text style={{ color: '#f5ede0cc', fontFamily: f.body, fontSize: 13, lineHeight: 20 }} numberOfLines={2}>{item.synopsis}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.gold, paddingHorizontal: 18, paddingVertical: 11, borderRadius: 14 }}><Ionicons name="play" size={16} color={c.bg} /><Text style={{ color: c.bg, fontFamily: f.title, fontSize: 14 }}>Watch now</Text></View>
            <Text style={{ color: c.muted, fontFamily: f.body, fontSize: 12 }} numberOfLines={1}>by {item.creatorName}</Text>
          </View>
        </View>
      </MotionPressable>)}
    </ScrollView>
    {slides.length > 1 && <View pointerEvents="none" style={{ position: 'absolute', left: 24, right: 24, bottom: 14, flexDirection: 'row', gap: 6 }}>
      {slides.map((item, i) => <View key={item.id} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: '#ffffff33', overflow: 'hidden' }}>{i < index ? <View style={{ flex: 1, backgroundColor: c.gold }} /> : i === index ? <Animated.View style={[{ height: 3, backgroundColor: c.gold }, reducedMotion ? { width: '100%' } : bar]} /> : null}</View>)}
    </View>}
  </View>;
}
