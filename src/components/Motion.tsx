import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeInDown, ReduceMotion, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import type { PropsWithChildren, ReactNode } from 'react';
import { useExperience } from '@/providers/Experience';
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
type Props = Omit<PressableProps, 'style' | 'children'> & { children?: ReactNode; style?: StyleProp<ViewStyle>; feedback?: boolean };
export function MotionPressable({ children, style, onPress, onPressIn, onPressOut, feedback = true, ...props }: Props) {
  const { reducedMotion, haptic } = useExperience();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: reducedMotion ? 1 : scale.get() }] }));
  return <AnimatedPressable hitSlop={6} {...props} accessibilityRole={props.accessibilityRole ?? 'button'} style={[style, animated]} onPressIn={e => { if (!reducedMotion) scale.set(withSpring(0.965, { damping: 22, stiffness: 420, reduceMotion: ReduceMotion.System })); onPressIn?.(e); }} onPressOut={e => { scale.set(withSpring(1, { damping: 16, stiffness: 350, reduceMotion: ReduceMotion.System })); onPressOut?.(e); }} onPress={e => { if (feedback) haptic(); onPress?.(e); }}>{children}</AnimatedPressable>;
}
export function Reveal({ children, delay = 0, style }: PropsWithChildren<{ delay?: number; style?: StyleProp<ViewStyle> }>) {
  const { reducedMotion } = useExperience();
  return <Animated.View entering={reducedMotion ? undefined : FadeInDown.duration(240).delay(Math.min(delay, 120)).reduceMotion(ReduceMotion.System)} style={style}>{children}</Animated.View>;
}
