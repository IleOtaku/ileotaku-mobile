import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';

const COLORS = ['#f18273', '#ffd76a', '#ff6bd6', '#f5ede0', '#f18273', '#ff8a3d', '#f18273', '#ffc2e0'];

/** Little hearts that fly out from a like, on top of the big one. Remount (new `key`) to replay. */
export function HeartBurst({ size = 120, duration = 900 }: { size?: number; duration?: number }) {
  const t = useSharedValue(0);
  useEffect(() => { t.set(withTiming(1, { duration, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System })); }, [t, duration]);
  return <View pointerEvents="none" style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>{COLORS.map((color, i) => <Particle key={i} i={i} n={COLORS.length} color={color} size={size} t={t} />)}</View>;
}

function Particle({ i, n, color, size, t }: { i: number; n: number; color: string; size: number; t: SharedValue<number> }) {
  const angle = (i / n) * Math.PI * 2 - Math.PI / 2, reach = size * (0.9 + (i % 3) * 0.18);
  const style = useAnimatedStyle(() => {
    const p = t.get();
    return { opacity: p < 0.7 ? 1 : (1 - p) / 0.3, transform: [{ translateX: Math.cos(angle) * reach * p }, { translateY: Math.sin(angle) * reach * p - p * p * 30 }, { scale: 0.4 + p * 0.6 }, { rotate: `${(i % 2 ? 1 : -1) * p * 40}deg` }] };
  });
  return <Animated.View style={[{ position: 'absolute' }, style]}><Ionicons name="heart" size={18 + (i % 3) * 6} color={color} /></Animated.View>;
}
