import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useIsFocused } from 'expo-router';
import { useAppActive } from '@/hooks/useAppActive';
import { useExperience } from '@/providers/Experience';

export function PendingClock({ color, size = 14 }: { color: string; size?: number }) {
  const { reducedMotion } = useExperience(), focused = useIsFocused(), foreground = useAppActive();
  const active = focused && foreground;
  const turn = useSharedValue(0);
  useEffect(() => {
    if (!reducedMotion && active) turn.set(withRepeat(withTiming(360, { duration: 1400, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(turn);
  }, [active, reducedMotion, turn]);
  const hand = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get()}deg` }] }));
  return <View accessible={false} style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1.2, borderColor: color }}>
    <View style={{ position: 'absolute', top: size / 2 - 1.8, left: size / 2 - 1.2, width: size * 0.23, height: 1.2, backgroundColor: color }} />
    <Animated.View style={[{ position: 'absolute', inset: 0 }, hand]}><View style={{ position: 'absolute', left: size / 2 - 1.8, top: size * 0.14, width: 1.2, height: size * 0.35, borderRadius: 1, backgroundColor: color }} /></Animated.View>
  </View>;
}
