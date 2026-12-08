import { useEffect, useRef } from 'react';
import { Modal, Pressable, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, interpolate, ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { useExperience } from '@/providers/Experience';
import { fonts as f } from '@/lib/theme';
import { giftIsFullScreen, giftLabel, type GiftDef } from '@/shared/gifts';

const rand = (i: number, salt = 0) => { const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453; return x - Math.floor(x); };

/**
 * The moment a gift lands. Small gifts float up in a stream (one per item in a combo, up to 14);
 * blaze, legend and mythic gifts take the whole screen with turning light rays, a burst of the gift
 * and the recipient's name.
 */
export function GiftBurst({ gift, quantity, to, onDone }: { gift: GiftDef; quantity: number; to: string; onDone: () => void }) {
  const { reducedMotion, haptic } = useExperience();
  const { width, height } = useWindowDimensions();
  const big = giftIsFullScreen(gift, quantity);
  const progress = useSharedValue(0), pop = useSharedValue(0), spin = useSharedValue(0);
  const done = useRef(false);
  const finish = () => { if (!done.current) { done.current = true; onDone(); } };
  useEffect(() => {
    haptic('success');
    progress.set(withTiming(1, { duration: reducedMotion ? 1400 : big ? 3600 : 2600, easing: Easing.linear, reduceMotion: ReduceMotion.Never }, ok => { if (ok) scheduleOnRN(finish); }));
    pop.set(withDelay(big ? 250 : 0, withSpring(1, { damping: 9, stiffness: 160, reduceMotion: ReduceMotion.System })));
    if (!reducedMotion) spin.set(withRepeat(withTiming(1, { duration: 9000, easing: Easing.linear }), -1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const veil = useAnimatedStyle(() => ({ opacity: interpolate(progress.get(), [0, 0.08, 0.88, 1], [0, 1, 1, 0]) }));
  // The gift flips in like a tossed coin, three turns that settle face-on, then keeps turning
  // slowly in 3D while it's on screen.
  const hero = useAnimatedStyle(() => ({ transform: [{ perspective: 900 }, { scale: interpolate(pop.get(), [0, 1], [0.2, 1]) }, { rotateY: `${interpolate(pop.get(), [0, 1], [big ? 1080 : 540, 0]) + Math.sin(progress.get() * Math.PI * 3) * 14}deg` }, { rotateX: `${Math.sin(progress.get() * Math.PI * 2) * 6}deg` }, { rotate: `${interpolate(pop.get(), [0, 1], [-25, 0])}deg` }] }));
  const rays = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.get() * 360}deg` }] }));
  // A second fan of light laid back in perspective, turning the other way, gives the rays depth.
  const floorRays = useAnimatedStyle(() => ({ transform: [{ perspective: 800 }, { rotateX: '62deg' }, { rotate: `${-spin.get() * 540}deg` }] }));
  const ray = Math.max(width, height) * 1.3;
  const stream = Math.min(14, Math.max(3, quantity));
  return <Modal transparent visible statusBarTranslucent animationType="none" onRequestClose={finish}>
    <Pressable accessibilityRole="button" accessibilityLabel={`${giftLabel(gift, quantity)} sent to ${to}. Tap to close.`} onPress={finish} style={{ flex: 1 }}>
      <Animated.View style={[{ flex: 1, alignItems: 'center', justifyContent: big ? 'center' : 'flex-end' }, veil]}>
        {big ? <LinearGradient colors={[`${gift.colors[0]}ee`, '#0c0a07f5']} style={{ position: 'absolute', inset: 0 }} /> : <LinearGradient colors={['transparent', '#0c0a07cc']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: height * 0.6 }} />}
        {big && !reducedMotion && <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: ray, height: ray, left: (width - ray) / 2, top: (height - ray) / 2 }, rays]}>
          <Svg width={ray} height={ray} viewBox="-100 -100 200 200">{Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2, b = a + Math.PI / 24; return <Path key={i} d={`M0 0 L${Math.cos(a) * 140} ${Math.sin(a) * 140} L${Math.cos(b) * 140} ${Math.sin(b) * 140} Z`} fill={gift.colors[1]} opacity={0.16} />; })}</Svg>
        </Animated.View>}
        {big && !reducedMotion && <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: ray * 0.8, height: ray * 0.8, left: (width - ray * 0.8) / 2, top: (height - ray * 0.8) / 2 + height * 0.18 }, floorRays]}>
          <Svg width={ray * 0.8} height={ray * 0.8} viewBox="-100 -100 200 200">{Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2, b = a + Math.PI / 32; return <Path key={i} d={`M0 0 L${Math.cos(a) * 140} ${Math.sin(a) * 140} L${Math.cos(b) * 140} ${Math.sin(b) * 140} Z`} fill={gift.colors[0]} opacity={0.22} />; })}</Svg>
        </Animated.View>}
        {!reducedMotion && Array.from({ length: big ? 16 : stream }, (_, i) => <Floater key={i} i={i} n={big ? 16 : stream} big={big} emoji={gift.emoji} progress={progress} width={width} height={height} />)}
        <Animated.View style={[{ alignItems: 'center', gap: 10, padding: 24, marginBottom: big ? 0 : 140 }, hero]}>
          <Text style={{ fontSize: big ? 120 : 72 }}>{gift.emoji}</Text>
          <Text style={{ color: '#fff', fontFamily: f.title, fontSize: big ? 30 : 22, textAlign: 'center', textShadowColor: gift.colors[1], textShadowRadius: 14 }}>{giftLabel(gift, quantity)}</Text>
          <View style={{ backgroundColor: '#0009', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6 }}><Text style={{ color: '#ffd76a', fontFamily: f.semibold, fontSize: 12 }}>for {to} · {(gift.coins * quantity).toLocaleString()} coins</Text></View>
        </Animated.View>
      </Animated.View>
    </Pressable>
  </Modal>;
}

function Floater({ i, n, big, emoji, progress, width, height }: { i: number; n: number; big: boolean; emoji: string; progress: SharedValue<number>; width: number; height: number }) {
  const r1 = rand(i, 1), r2 = rand(i, 2), depth = 0.5 + rand(i, 3) * 1.1, size = (big ? 26 + r1 * 30 : 34 + r2 * 16) * (big ? depth : 1);
  const style = useAnimatedStyle(() => {
    const p = progress.get();
    if (big) {
      const t = Math.min(1, Math.max(0, (p - 0.08) / 0.7)), a = (i / n) * Math.PI * 2 + r1, dist = t * Math.min(width, height) * (0.4 + r2 * 0.3);
      // Near pieces rush past the viewer, growing; far ones drift out small. All of them tumble.
      return { opacity: t > 0 && t < 1 ? (1 - t * 0.6) * (0.5 + 0.5 * Math.min(1, depth)) : 0, transform: [{ perspective: 400 }, { translateX: width / 2 - size / 2 + Math.cos(a) * dist }, { translateY: height / 2 - size / 2 + Math.sin(a) * dist }, { scale: 0.5 + t * depth * 1.4 }, { rotateX: `${t * 360 * r1}deg` }, { rotateY: `${t * 540 * r2}deg` }, { rotate: `${t * 400 * (r2 - 0.5)}deg` }] };
    }
    const t = Math.min(1, Math.max(0, (p - (i / n) * 0.5) / 0.55));
    return { opacity: t > 0 && t < 1 ? (t > 0.7 ? (1 - t) / 0.3 : 1) : 0, transform: [{ perspective: 400 }, { translateX: width * 0.62 + Math.sin(t * Math.PI * 2 + i) * 30 + (r1 - 0.5) * 60 }, { translateY: height - 120 - t * height * 0.6 }, { scale: 0.6 + t * 0.6 }, { rotateY: `${t * 360 * (r2 > 0.5 ? 1 : -1)}deg` }] };
  });
  return <Animated.Text accessible={false} style={[{ position: 'absolute', left: 0, top: 0, fontSize: size }, style]}>{emoji}</Animated.Text>;
}
