import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useExperience } from '@/providers/Experience';
import { safeMediaUrl } from '@/lib/policy';

/**
 * A record that really turns: grooves and label spin while the light stays put, and the whole disc
 * sits tilted in 3D, rocking gently as if on a platter. `tilt` 0 lays it flat (for small sizes).
 */
export function Vinyl({ size, art, spinning, tilt = 0, accent = '#d4a843' }: { size: number; art?: string; spinning: boolean; tilt?: number; accent?: string }) {
  const { reducedMotion } = useExperience();
  const turn = useSharedValue(0), rock = useSharedValue(0);
  useEffect(() => {
    if (!spinning || reducedMotion) { cancelAnimation(turn); return; }
    const from = turn.get() % 360;
    turn.set(from);
    turn.set(withRepeat(withTiming(from + 360, { duration: 3600, easing: Easing.linear }), -1));
    return () => cancelAnimation(turn);
  }, [reducedMotion, spinning, turn]);
  useEffect(() => {
    if (!tilt || reducedMotion) return;
    rock.set(withRepeat(withSequence(withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.sin) }), withTiming(-1, { duration: 2600, easing: Easing.inOut(Easing.sin) })), -1, true));
    return () => cancelAnimation(rock);
  }, [reducedMotion, rock, tilt]);
  const platter = useAnimatedStyle(() => ({ transform: [{ perspective: size * 4 }, { rotateX: `${tilt}deg` }, { rotateY: `${rock.get() * tilt * 0.35}deg` }] }));
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get()}deg` }] }));
  const label = size * 0.42, cover = safeMediaUrl(art);
  const grooves = Array.from({ length: Math.max(3, Math.round(size / 14)) }, (_, i) => size * 0.25 + i * ((size * 0.24) / Math.max(3, Math.round(size / 14))));
  return <Animated.View style={[{ width: size, height: size }, platter]}>
    {tilt > 0 && <View style={{ position: 'absolute', left: size * 0.06, right: size * 0.06, bottom: -size * 0.08, height: size * 0.16, borderRadius: size, backgroundColor: '#000', opacity: 0.45 }} />}
    <Animated.View style={[{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: '#0d0b09' }, spin]}>
      <Svg width={size} height={size}>
        <Defs><RadialGradient id="sheen" cx="50%" cy="50%" r="50%"><Stop offset="0.55" stopColor="#1c1814" /><Stop offset="0.9" stopColor="#0a0806" /><Stop offset="1" stopColor="#2a241d" /></RadialGradient></Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill="url(#sheen)" />
        {grooves.map(r => <Circle key={r} cx={size / 2} cy={size / 2} r={r} stroke="#ffffff10" strokeWidth={0.8} fill="none" />)}
      </Svg>
      <View style={{ position: 'absolute', left: (size - label) / 2, top: (size - label) / 2, width: label, height: label, borderRadius: label / 2, overflow: 'hidden', backgroundColor: accent, alignItems: 'center', justifyContent: 'center' }}>
        {cover ? <Image source={cover} contentFit="cover" style={{ width: '100%', height: '100%' }} /> : <Ionicons name="musical-notes" size={label * 0.45} color="#1a1408" />}
        <View style={{ position: 'absolute', width: Math.max(4, size * 0.04), height: Math.max(4, size * 0.04), borderRadius: size, backgroundColor: '#0d0b09' }} />
      </View>
    </Animated.View>
    {/* The highlight doesn't turn with the record, which is what makes it read as a shiny object. */}
    <LinearGradient pointerEvents="none" colors={['#ffffff00', '#ffffff22', '#ffffff00']} locations={[0.3, 0.5, 0.7]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', width: size, height: size, borderRadius: size / 2 }} />
  </Animated.View>;
}

/** Equaliser bars that dance while a sound plays. */
export function Equaliser({ playing, color, height = 18 }: { playing: boolean; color: string; height?: number }) {
  return <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, height }}>{[0, 1, 2, 3].map(i => <Bar key={i} index={i} playing={playing} color={color} height={height} />)}</View>;
}
function Bar({ index, playing, color, height }: { index: number; playing: boolean; color: string; height: number }) {
  const { reducedMotion } = useExperience(), level = useSharedValue(0.3);
  useEffect(() => {
    if (!playing || reducedMotion) { level.set(withTiming(0.3, { duration: 200 })); return; }
    const d = 260 + index * 70;
    level.set(withRepeat(withSequence(withTiming(1, { duration: d }), withTiming(0.25 + index * 0.1, { duration: d })), -1, true));
    return () => cancelAnimation(level);
  }, [index, level, playing, reducedMotion]);
  const style = useAnimatedStyle(() => ({ height: level.get() * height }));
  return <Animated.View style={[{ width: 3, borderRadius: 2, backgroundColor: color }, style]} />;
}
