import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withSpring, type SharedValue } from 'react-native-reanimated';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useExperience } from '@/providers/Experience';
import { useColors } from '@/lib/theme';

function FanCard({ uri, spread, open, w, h, width }: { uri: string; spread: number; open: SharedValue<number>; w: number; h: number; width: number }) {
  const c = useColors();
  const style = useAnimatedStyle(() => ({
    transform: [{ perspective: 700 }, { translateX: spread * width * 0.2 * open.value }, { rotateY: `${spread * -18 * open.value}deg` }, { rotateZ: `${spread * 6 * open.value}deg` }, { translateY: Math.abs(spread) * 6 * open.value }],
  }));
  return <Animated.View style={[{ position: 'absolute', width: w, height: h, borderRadius: 10, overflow: 'hidden', borderWidth: 1, borderColor: '#ffffff1f', backgroundColor: c.raised, shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 6 }, style]}>
    <Image source={{ uri }} style={{ flex: 1 }} contentFit="cover" />
  </Animated.View>;
}

/** Up to three covers fanned out in 3D like books on a table; they spread open as they appear. */
export function ListCover({ covers, width = 120 }: { covers: (string | undefined)[]; width?: number }) {
  const c = useColors(), { reducedMotion } = useExperience(), open = useSharedValue(reducedMotion ? 1 : 0);
  useEffect(() => { if (!reducedMotion) open.value = withDelay(120, withSpring(1, { damping: 11, stiffness: 120, reduceMotion: ReduceMotion.System })); }, [open, reducedMotion]);
  const shown = covers.filter((u): u is string => !!u).slice(0, 3), w = width * 0.62, h = w * 1.42;
  return <View style={{ width, height: h + 14, alignItems: 'center', justifyContent: 'center' }}>
    {shown.length === 0 ? <View style={{ width: w, height: h, borderRadius: 10, backgroundColor: c.raised, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="albums-outline" size={26} color={c.dim} /></View> : null}
    {shown.map((uri, i) => <FanCard key={`${uri}-${i}`} uri={uri} spread={i - (shown.length - 1) / 2} open={open} w={w} h={h} width={width} />)}
  </View>;
}
