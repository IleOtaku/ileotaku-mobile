import { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useExperience } from '@/providers/Experience';
import { emojiOnly } from '@/lib/messagePresentation';
export function AnimatedEmoji({
  text,
  visible = true,
}: {
  text: string;
  visible?: boolean;
}) {
  const emojis = emojiOnly(text),
    { reducedMotion, haptic } = useExperience(),
    pulse = useSharedValue(1),
    burst = useSharedValue(1);
  const hearts = /[❤💖💕💗💘😍🥰]/u.test(text),
    fire = /[🔥💥🚀⚡]/u.test(text);
  const style = useAnimatedStyle(() => ({
    transform: [
      { scale: pulse.get() },
      { rotate: `${(pulse.get() - 1) * (hearts ? 14 : -28)}deg` },
    ],
  }));
  function play() {
    if (reducedMotion || !visible) return;
    pulse.set(
      withSequence(
        withSpring(1.22, {
          damping: hearts ? 6 : 9,
          stiffness: 240,
          reduceMotion: ReduceMotion.System,
        }),
        withTiming(1, { duration: 350, reduceMotion: ReduceMotion.System }),
        withTiming(1.12, { duration: 150, reduceMotion: ReduceMotion.System }),
        withSpring(1, { damping: 12, reduceMotion: ReduceMotion.System }),
      ),
    );
    burst.set(0);
    burst.set(
      withTiming(1, {
        duration: 1100,
        easing: Easing.out(Easing.cubic),
        reduceMotion: ReduceMotion.System,
      }),
    );
  }
  useEffect(() => {
    if (visible && !reducedMotion) {
      pulse.set(
        withDelay(
          80,
          withSequence(
            withSpring(1.2, { damping: 8, reduceMotion: ReduceMotion.System }),
            withSpring(1, { damping: 10, reduceMotion: ReduceMotion.System }),
          ),
        ),
      );
      burst.set(0);
      burst.set(
        withTiming(1, { duration: 1100, reduceMotion: ReduceMotion.System }),
      );
    }
    return () => {
      cancelAnimation(pulse);
      cancelAnimation(burst);
      pulse.set(1);
      burst.set(1);
    };
  }, [visible, reducedMotion, pulse, burst]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${text}. Replay emoji animation`}
      onPress={() => {
        play();
        haptic();
      }}
      style={{
        minHeight: 100,
        minWidth: emojis.length * 64,
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 12,
      }}
    >
      <View pointerEvents="none" style={{ position: 'absolute', inset: 0 }}>
        {[0, 1, 2, 3, 4, 5].map((index) => (
          <Particle
            key={index}
            progress={burst}
            index={index}
            glyph={hearts ? '♥' : fire ? '✦' : '✧'}
            color={hearts ? '#ff8fa5' : '#f0c96a'}
          />
        ))}
      </View>
      <Animated.Text
        style={[
          {
            color: '#f5ede0',
              fontSize: emojis.length > 1 ? 49 : 65,
            lineHeight: 82,
            textAlign: 'center',
          },
          style,
        ]}
      >
        {emojis.join('')}
      </Animated.Text>
    </Pressable>
  );
}
function Particle({
  progress,
  index,
  glyph,
  color,
}: {
  progress: ReturnType<typeof useSharedValue<number>>;
  index: number;
  glyph: string;
  color: string;
}) {
  const angle = (index * Math.PI) / 3;
  const style = useAnimatedStyle(() => ({
    opacity: Math.max(0, (1 - progress.get()) * 0.8),
    transform: [
      { translateX: Math.cos(angle) * progress.get() * 70 },
      {
        translateY: Math.sin(angle) * progress.get() * 60 - progress.get() * 25,
      },
      { scale: 0.3 + progress.get() * 0.9 },
    ],
  }));
  return (
    <Animated.View
      style={[{ position: 'absolute', left: '44%', top: '35%' }, style]}
    >
      <Text style={{ color, fontSize: 22 }}>{glyph}</Text>
    </Animated.View>
  );
}
