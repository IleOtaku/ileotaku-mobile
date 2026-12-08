import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useExperience } from '@/providers/Experience';
import { useColors, fonts as f } from '@/lib/theme';
import { MotionPressable } from '../Motion';

/** "♫ Song · Artist" under a caption, scrolling like a ticker while the clip plays. Tap for the sound page. */
export function SoundRow({ id, title, artist, playing }: { id: string; title?: string; artist?: string; playing: boolean }) {
  const c = useColors(), { reducedMotion } = useExperience();
  const label = `${title || 'Original sound'}${artist ? ` · ${artist}` : ''}`;
  const [box, setBox] = useState(0), [text, setText] = useState(0);
  const x = useSharedValue(0), overflow = text > box && box > 0;
  useEffect(() => {
    if (!playing || reducedMotion || !overflow) { cancelAnimation(x); x.set(withTiming(0, { duration: 250 })); return; }
    const distance = text + 40;
    x.set(0);
    x.set(withDelay(900, withRepeat(withTiming(-distance, { duration: distance * 28, easing: Easing.linear }), -1)));
    return () => cancelAnimation(x);
  }, [overflow, playing, reducedMotion, text, x]);
  const ticker = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  const style = { color: c.text, fontFamily: f.semibold, fontSize: 12, textShadowColor: '#000', textShadowRadius: 6 } as const;
  return <MotionPressable accessibilityLabel={`Sound: ${label}`} onPress={() => router.push({ pathname: '/sound/[id]', params: { id } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 7, maxWidth: 230, minHeight: 30 }}>
    <Ionicons name="musical-notes" size={13} color={c.text} />
    <View style={{ flex: 1, height: 18, overflow: 'hidden' }} onLayout={e => setBox(e.nativeEvent.layout.width)}>
      {/* Laid out wider than the row so the label measures at its natural width. */}
      <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: 4000, flexDirection: 'row', gap: 40 }, ticker]}>
        <Text style={style} onLayout={e => setText(e.nativeEvent.layout.width)}>{label}</Text>
        {overflow && <Text style={style}>{label}</Text>}
      </Animated.View>
    </View>
  </MotionPressable>;
}
