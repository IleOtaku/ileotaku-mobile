import { useEffect } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { MotionPressable } from '@/components/Motion';
import { useExperience } from '@/providers/Experience';
import { fonts as f } from '@/lib/theme';
import { activeSeason, seasonDaysLeft, type Season } from '@/shared/seasons';

const rand = (i: number, salt = 0) => { const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453; return x - Math.floor(x); };

export function useSeason(): Season | null { return activeSeason(); }

/** Snow drifting down over a screen while a season is on. Touches pass straight through. */
export function Snowfall({ count = 16 }: { count?: number }) {
  const season = useSeason(), { reducedMotion } = useExperience();
  const { width, height } = useWindowDimensions();
  const t = useSharedValue(0);
  useEffect(() => {
    if (!season || reducedMotion) return;
    t.set(withRepeat(withTiming(1, { duration: 14000, easing: Easing.linear }), -1));
    return () => cancelAnimation(t);
  }, [reducedMotion, season, t]);
  if (!season || reducedMotion) return null;
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>{Array.from({ length: count }, (_, i) => <Flake key={i} i={i} glyph={season.snow[i % season.snow.length] ?? '❄'} t={t} width={width} height={height} />)}</View>;
}

function Flake({ i, glyph, t, width, height }: { i: number; glyph: string; t: SharedValue<number>; width: number; height: number }) {
  const speed = 1 + Math.floor(rand(i, 1) * 3), x0 = rand(i, 2) * width, size = 10 + rand(i, 3) * 12, phase = rand(i, 4), opacity = 0.35 + rand(i, 5) * 0.5;
  const style = useAnimatedStyle(() => {
    const p = (t.get() * speed + phase) % 1;
    return { opacity, transform: [{ translateX: x0 + Math.sin(p * Math.PI * 4 + i) * 22 }, { translateY: -30 + p * (height + 60) }, { rotate: `${p * 360}deg` }] };
  });
  return <Animated.Text accessible={false} style={[{ position: 'absolute', left: 0, top: 0, color: '#ffffff', fontSize: size, textShadowColor: '#cfe6ff', textShadowRadius: 6 }, style]}>{glyph}</Animated.Text>;
}

const BULBS = ['#ff3b3b', '#2ecc71', '#ffd76a', '#4da3ff'];
/** A string of fairy lights that twinkle in turn. */
export function FairyLights({ count = 18 }: { count?: number }) {
  const { reducedMotion } = useExperience(), t = useSharedValue(0);
  useEffect(() => {
    if (reducedMotion) return;
    t.set(withRepeat(withTiming(1, { duration: 1600, easing: Easing.linear }), -1));
    return () => cancelAnimation(t);
  }, [reducedMotion, t]);
  return <View accessible={false} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 6 }}>{Array.from({ length: count }, (_, i) => <Bulb key={i} i={i} t={t} />)}</View>;
}

function Bulb({ i, t }: { i: number; t: SharedValue<number> }) {
  const color = BULBS[i % BULBS.length] ?? '#ffd76a';
  const style = useAnimatedStyle(() => { const on = Math.floor(t.get() * 4) % 4 === i % 4; return { opacity: on ? 1 : 0.45, transform: [{ scale: on ? 1.15 : 1 }, { translateY: Math.sin(i * 0.9) * 3 }] }; });
  return <Animated.View style={[{ width: 9, height: 12, borderRadius: 6, backgroundColor: color, shadowColor: color, shadowOpacity: 0.9, shadowRadius: 6, elevation: 3 }, style]} />;
}

/** The Discover greeting while a season is on, with the season's limited pack. */
export function SeasonGreeting() {
  const season = useSeason(), { reducedMotion } = useExperience();
  const glow = useSharedValue(0);
  useEffect(() => {
    if (!season || reducedMotion) return;
    glow.set(withRepeat(withSequence(withTiming(1, { duration: 1800 }), withTiming(0, { duration: 1800 })), -1));
    return () => cancelAnimation(glow);
  }, [glow, reducedMotion, season]);
  const tree = useAnimatedStyle(() => ({ transform: [{ scale: 1 + glow.get() * 0.08 }, { rotate: `${(glow.get() - 0.5) * 8}deg` }] }));
  if (!season) return null;
  const days = seasonDaysLeft(season);
  return <View style={{ borderRadius: 26, overflow: 'hidden', borderWidth: 1, borderColor: '#c0392b88' }}>
    <LinearGradient colors={['#5a1414', '#1f3d22', '#120e08']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 20, gap: 14 }}>
      <FairyLights />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Animated.Text style={[{ fontSize: 46 }, tree]}>🎄</Animated.Text>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ color: '#ffd76a', fontFamily: f.title, fontSize: 21 }}>{season.greeting}</Text>
          <Text style={{ color: '#f5ede0cc', fontFamily: f.body, fontSize: 13, lineHeight: 20 }}>{season.line}</Text>
        </View>
      </View>
      {season.packId && <MotionPressable accessibilityLabel="Open the Christmas pack" onPress={() => router.push('/packs')} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#0006', borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12 }}>
        <Text style={{ color: '#f5ede0', fontFamily: f.semibold, fontSize: 13 }}>🎁 Christmas 2026 flair pack</Text>
        <Text style={{ color: '#ff8a8a', fontFamily: f.title, fontSize: 12 }}>{days} day{days === 1 ? '' : 's'} left →</Text>
      </MotionPressable>}
    </LinearGradient>
  </View>;
}
