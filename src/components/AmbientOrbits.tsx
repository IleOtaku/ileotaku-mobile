import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useAppActive } from '@/hooks/useAppActive';
import { useExperience } from '@/providers/Experience';

/** UI-thread decoration only. Hidden screens and background apps do no animation work. */
export function AmbientOrbits({ active }: { active: boolean }) {
  const foreground = useAppActive(),
    { reducedMotion } = useExperience();
  const phase = useSharedValue(0);
  useEffect(() => {
    if (active && foreground && !reducedMotion) {
      phase.set(0);
      phase.set(
        withRepeat(
          withTiming(360, {
            duration: 64000,
            easing: Easing.linear,
            reduceMotion: ReduceMotion.System,
          }),
          -1,
          false,
          undefined,
          ReduceMotion.System,
        ),
      );
    }
    return () => cancelAnimation(phase);
  }, [active, foreground, reducedMotion, phase]);
  const outer = useAnimatedStyle(() => ({
    transform: [{ rotate: `${phase.get()}deg` }],
  }));
  const inner = useAnimatedStyle(() => ({
    transform: [{ rotate: `${-phase.get() * 2}deg` }],
  }));
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
    >
      <Animated.View style={[styles.outer, outer]}>
        <View style={styles.goldMoon} />
        <View style={styles.faintMoon} />
      </Animated.View>
      <Animated.View style={[styles.inner, inner]}>
        <View style={styles.smallMoon} />
      </Animated.View>
    </View>
  );
}
const styles = StyleSheet.create({
  outer: {
    position: 'absolute',
    width: 520,
    height: 520,
    borderRadius: 260,
    borderWidth: 1,
    borderColor: '#d4a84325',
    top: -160,
    right: -230,
  },
  inner: {
    position: 'absolute',
    width: 380,
    height: 380,
    borderRadius: 190,
    borderWidth: 1,
    borderColor: '#d4a84320',
    top: -90,
    right: -160,
  },
  goldMoon: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#d4a843',
    top: 338,
    left: 7,
  },
  faintMoon: {
    position: 'absolute',
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#e1c69a80',
    bottom: 12,
    right: 164,
  },
  smallMoon: {
    position: 'absolute',
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#eaa28a90',
    left: 14,
    top: 267,
  },
});
