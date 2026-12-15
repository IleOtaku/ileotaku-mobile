import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import { HeartBurst } from './HeartBurst';

export type TapHeartSpot = { id: number; x: number; y: number; tilt: number };
const SIZE = 86;
/** Total on-screen time: a quick pop (140 ms), a short hold, then it floats up and fades. */
export const TAP_HEART_MS = 560;

/** The double-tap like: a heart that pops where you tapped and is gone in about half a second. */
export function TapHeart({ spot, onDone }: { spot: TapHeartSpot; onDone: (id: number) => void }) {
  const t = useSharedValue(0), fade = useSharedValue(1);
  useEffect(() => {
    t.set(withTiming(1, { duration: 140, easing: Easing.out(Easing.back(2)), reduceMotion: ReduceMotion.System }));
    fade.set(withSequence(
      withTiming(1, { duration: 300 }),
      withTiming(0, { duration: TAP_HEART_MS - 300, easing: Easing.in(Easing.quad), reduceMotion: ReduceMotion.System }),
    ));
    const done = setTimeout(() => onDone(spot.id), TAP_HEART_MS + 40);
    return () => clearTimeout(done);
  }, [t, fade, onDone, spot.id]);
  const style = useAnimatedStyle(() => {
    const out = 1 - fade.get();
    return { opacity: fade.get(), transform: [{ translateY: -out * 46 }, { scale: 0.4 + t.get() * 0.6 + out * 0.25 }, { rotate: `${spot.tilt}deg` }] };
  });
  return <View pointerEvents="none" style={{ position: 'absolute', left: spot.x - SIZE / 2, top: spot.y - SIZE / 2, width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' }}>
    <View style={{ position: 'absolute' }}><HeartBurst size={70} duration={TAP_HEART_MS} /></View>
    <Animated.View style={style}><Ionicons name="heart" size={SIZE} color="#ff3b5c" style={{ textShadowColor: '#0006', textShadowRadius: 10, textShadowOffset: { width: 0, height: 2 } }} /></Animated.View>
  </View>;
}
