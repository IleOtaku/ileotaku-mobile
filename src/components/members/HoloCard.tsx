import { useEffect, useMemo, type ReactNode } from 'react';
import { PanResponder, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { useExperience } from '@/providers/Experience';

/**
 * A membership card that exists in 3D: drag it and it tilts toward your finger, the foil sheen slides
 * across it as the angle changes, and it springs back flat. Left alone it sways a little.
 */
export function HoloCard({ width, colors, foil, children }: { width: number; colors: readonly [string, string, ...string[]]; foil: string; children: ReactNode }) {
  const { reducedMotion, haptic } = useExperience();
  const height = Math.round(width * 0.62);
  const rx = useSharedValue(0), ry = useSharedValue(0), idle = useSharedValue(0), lift = useSharedValue(0);
  useEffect(() => {
    if (reducedMotion) return;
    idle.set(withRepeat(withSequence(withTiming(1, { duration: 3200, easing: Easing.inOut(Easing.sin) }), withTiming(-1, { duration: 3200, easing: Easing.inOut(Easing.sin) })), -1, true));
    return () => cancelAnimation(idle);
  }, [idle, reducedMotion]);
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => !reducedMotion,
    onMoveShouldSetPanResponder: (_, g) => !reducedMotion && Math.abs(g.dx) + Math.abs(g.dy) > 4,
    onPanResponderGrant: e => {
      haptic();
      lift.set(withSpring(1, { damping: 14 }));
      rx.set(withSpring(-(e.nativeEvent.locationY / height - 0.5) * 30, { damping: 16 }));
      ry.set(withSpring((e.nativeEvent.locationX / width - 0.5) * 34, { damping: 16 }));
    },
    onPanResponderMove: e => {
      rx.set(-(Math.min(height, Math.max(0, e.nativeEvent.locationY)) / height - 0.5) * 30);
      ry.set((Math.min(width, Math.max(0, e.nativeEvent.locationX)) / width - 0.5) * 34);
    },
    onPanResponderRelease: () => { rx.set(withSpring(0, { damping: 9, stiffness: 90 })); ry.set(withSpring(0, { damping: 9, stiffness: 90 })); lift.set(withSpring(0)); },
    onPanResponderTerminate: () => { rx.set(withSpring(0)); ry.set(withSpring(0)); lift.set(withSpring(0)); },
  }), [haptic, height, lift, reducedMotion, rx, ry, width]);
  const card = useAnimatedStyle(() => ({
    transform: [{ perspective: 900 }, { rotateX: `${rx.get() + idle.get() * 3}deg` }, { rotateY: `${ry.get() + idle.get() * 6}deg` }, { scale: 1 + lift.get() * 0.04 }],
    shadowOpacity: 0.35 + lift.get() * 0.25, shadowRadius: 18 + lift.get() * 14,
  }));
  // The foil moves opposite the tilt, the way light slides over a real holographic card.
  const sheen = useAnimatedStyle(() => ({ transform: [{ translateX: -(ry.get() + idle.get() * 6) * (width / 30) }, { translateY: (rx.get() + idle.get() * 3) * (height / 40) }, { rotate: '25deg' }] }));
  return <Animated.View {...pan.panHandlers} style={[{ width, height, borderRadius: 22, shadowColor: foil, shadowOffset: { width: 0, height: 14 }, elevation: 14 }, card]}>
    <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: `${foil}88` }}>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: -height, left: width * 0.1, width: width * 0.5, height: height * 3 }, sheen]}>
        <LinearGradient colors={['#ffffff00', `${foil}33`, '#ffffff55', '#9ef7ff33', '#ff9ef533', '#ffffff00']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
      </Animated.View>
      <View style={{ flex: 1, padding: 20 }}>{children}</View>
    </LinearGradient>
  </Animated.View>;
}
