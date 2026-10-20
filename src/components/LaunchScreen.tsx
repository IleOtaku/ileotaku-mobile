import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Path, RadialGradient, Stop } from 'react-native-svg';
import Animated, { cancelAnimation, Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import * as SplashScreen from 'expo-splash-screen';
import { useExperience } from '@/providers/Experience';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedGroup = Animated.createAnimatedComponent(G);
const BG = '#0c0a07';
const eyePath = (open: number) => {
  'worklet';
  return `M56 260 C160 ${260 - 120 * open} 350 ${220 - 100 * open} 456 220 C350 ${220 + 160 * open} 160 ${260 + 160 * open} 56 260 Z`;
};

/** One finite intro; fonts, animation errors or backgrounding can never trap navigation. */
export function LaunchScreen({ ready, onFinish }: { ready: boolean; onFinish: () => void }) {
  const { reducedMotion, ready: preferencesReady } = useExperience(), { width } = useWindowDimensions();
  const [painted, setPainted] = useState(false), [finished, setFinished] = useState(false);
  const done = useRef(false);
  const openness = useSharedValue(0), iris = useSharedValue(0), orbit = useSharedValue(0), opacity = useSharedValue(1);
  const reveal = useSharedValue(0);
  const finish = useCallback(() => { if (!done.current) { done.current = true; onFinish(); } }, [onFinish]);
  const onLayout = useCallback(() => { setPainted(true); void SplashScreen.hideAsync().catch(() => {}); }, []);
  useEffect(() => {
    if (!painted || !preferencesReady) return;
    if (reducedMotion) { openness.set(1); reveal.set(1); orbit.set(1); iris.set(0); }
    else {
      openness.set(withSequence(withTiming(1, { duration: 460, easing: Easing.out(Easing.cubic) }), withDelay(510, withTiming(0.04, { duration: 90 })), withTiming(1, { duration: 180 })));
      iris.set(withSequence(withDelay(300, withTiming(13, { duration: 260 })), withTiming(-9, { duration: 300 }), withTiming(0, { duration: 250 })));
      orbit.set(withTiming(1, { duration: 1700, easing: Easing.out(Easing.cubic) }));
      reveal.set(withDelay(220, withTiming(1, { duration: 650 })));
    }
    const timer = setTimeout(() => setFinished(true), reducedMotion ? 160 : 1560);
    return () => { clearTimeout(timer); cancelAnimation(openness); cancelAnimation(iris); cancelAnimation(orbit); cancelAnimation(reveal); };
  }, [painted, preferencesReady, reducedMotion, openness, iris, orbit, reveal]);
  useEffect(() => {
    if (!ready || !finished) return;
    opacity.set(withTiming(0, { duration: reducedMotion ? 0 : 240 }));
    const timer = setTimeout(finish, reducedMotion ? 0 : 250);
    return () => clearTimeout(timer);
  }, [ready, finished, reducedMotion, opacity, finish]);
  useEffect(() => {
    const watchdog = setTimeout(finish, 8500);
    const subscription = AppState.addEventListener('change', state => { if (state !== 'active') finish(); });
    return () => { clearTimeout(watchdog); subscription.remove(); cancelAnimation(openness); cancelAnimation(iris); cancelAnimation(orbit); cancelAnimation(reveal); cancelAnimation(opacity); };
  }, [finish, openness, iris, orbit, reveal, opacity]);
  const lid = useAnimatedProps(() => ({ d: eyePath(openness.get()) }));
  const gaze = useAnimatedProps(() => ({ transform: `translate(${iris.get()}, 0)` }));
  const fade = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  const rings = useAnimatedStyle(() => ({ opacity: reveal.get() * 0.7, transform: [{ rotate: `${-32 + orbit.get() * 70}deg` }, { scale: 0.85 + orbit.get() * 0.15 }] }));
  const caption = useAnimatedStyle(() => ({ opacity: reveal.get(), transform: [{ translateY: (1 - reveal.get()) * 8 }] }));
  const eyeSize = useAnimatedStyle(() => ({ transform: [{ scale: 0.65 + orbit.get() * 0.35 }] }));
  const size = Math.min(width - 52, 340);
  return <Animated.View onLayout={onLayout} accessibilityViewIsModal accessibilityLabel="Opening IleOtaku" style={[styles.screen, fade]}>
    <Animated.View style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, eyeSize]} accessible={false} importantForAccessibility="no-hide-descendants">
      <Svg width={size * 1.5} height={size * 1.5} viewBox="0 0 512 512" style={{ position: 'absolute' }}><Defs><RadialGradient id="aura"><Stop offset="0" stopColor="#9b72ee" stopOpacity="0.22" /><Stop offset="0.55" stopColor="#5a356d" stopOpacity="0.09" /><Stop offset="1" stopColor={BG} stopOpacity="0" /></RadialGradient></Defs><Circle cx="256" cy="256" r="250" fill="url(#aura)" /></Svg>
      <Animated.View style={[styles.orbit, rings]}><View style={styles.star} /><View style={styles.moon} /></Animated.View>
      <Svg width={size} height={size} viewBox="0 0 512 512">
        <Defs><ClipPath id="eye-opening"><AnimatedPath animatedProps={lid} /></ClipPath><RadialGradient id="iris"><Stop offset="0" stopColor="#f6d17a" /><Stop offset="0.65" stopColor="#d3a141" /><Stop offset="1" stopColor="#b34e26" /></RadialGradient></Defs>
        <G fill="#d4a843"><Path d="M151 130 L187 101 L216 127 L190 151 Z M230 118 L253 83 L277 118 L253 147 Z M290 105 L332 121 L306 147 Z" /><Path d="M160 389 L199 407 L218 381 Z M230 394 L253 368 L277 394 L253 426 Z M292 390 L339 370 L314 409 Z" /></G>
        <G fill="#b85b30"><Path d="M99 167 L153 132 L138 163 Z M209 93 L237 84 L213 119 Z M270 85 L312 99 L289 124 Z M114 371 L167 380 L194 414 Z M269 414 L282 394 L298 405 Z" /></G>
        <G clipPath="url(#eye-opening)">
          <Path d="M20 150 H490 V420 H20 Z" fill="#f5e9cc" />
          <AnimatedGroup animatedProps={gaze}>
            <Ellipse cx="259" cy="247" rx="105" ry="125" fill="#130f09" /><Ellipse cx="259" cy="247" rx="94" ry="115" fill="url(#iris)" />
            <G stroke="#f3c963" strokeWidth="10" opacity="0.72">{Array.from({ length: 14 }, (_, i) => <Path key={i} d="M259 311 L259 352" transform={`rotate(${i * 25.7} 259 247)`} />)}</G>
            <Ellipse cx="257" cy="241" rx="43" ry="76" fill="#100d09" /><Ellipse cx="243" cy="252" rx="12" ry="32" fill="#d4a843" /><Circle cx="289" cy="208" r="16" fill="#fff7e4" />
          </AnimatedGroup>
        </G>
        <AnimatedPath animatedProps={lid} fill="none" stroke="#e2b74e" strokeWidth="10" strokeLinejoin="round" />
        <Path d="M45 244 Q188 122 455 171 L435 184 Q190 150 45 244 Z" fill="#e2b74e" />
        <Path d="M435 212 L479 208 L448 228 M67 275 L42 294 L64 255" stroke="#d4a843" strokeWidth="7" strokeLinecap="round" fill="none" />
      </Svg>
    </Animated.View>
    <Animated.View style={[styles.caption, caption]}><Text style={styles.name}>ÍLÉOTAKU</Text><View style={styles.rule} /><Text style={styles.tagline}>WORLDS WITHIN YOU.</Text></Animated.View>
  </Animated.View>;
}
const styles = StyleSheet.create({
  screen: { position: 'absolute', inset: 0, zIndex: 10000, elevation: 100, backgroundColor: BG, alignItems: 'center', justifyContent: 'center' },
  orbit: { position: 'absolute', width: '96%', height: '96%', borderRadius: 300, borderWidth: 1, borderColor: '#b49aff30', borderLeftColor: '#b49aff90', borderRightColor: '#e2b74e70', transform: [{ rotate: '-32deg' }] },
  star: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#c8afff', left: '15%', top: '11%' },
  moon: { width: 4, height: 4, borderRadius: 3, backgroundColor: '#e2b74e', left: '77%', top: '77%' },
  caption: { alignItems: 'center', gap: 16, marginTop: 12 },
  name: { color: '#f5ede0', fontSize: 27, letterSpacing: 8, fontWeight: '600' },
  rule: { width: 32, height: 1, backgroundColor: '#d4a843' },
  tagline: { color: '#aa9a84', fontSize: 9, letterSpacing: 4 },
});
