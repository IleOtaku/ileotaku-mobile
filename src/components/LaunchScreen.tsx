import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import * as SplashScreen from 'expo-splash-screen';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { BrandMark } from './BrandMark';
import { useExperience } from '@/providers/Experience';

/** The real favicon, with no minimum intro delay before opening the app. */
export function LaunchScreen({ ready, onFinish }: { ready: boolean; onFinish: () => void }) {
  const { reducedMotion, ready: preferencesReady } = useExperience();
  const [painted, setPainted] = useState(false);
  const done = useRef(false), pulse = useSharedValue(1), opacity = useSharedValue(1);
  const finish = useCallback(() => {
    if (done.current) return;
    done.current = true;
    void SplashScreen.hideAsync().catch(() => {});
    onFinish();
  }, [onFinish]);
  const onLayout = useCallback(() => { setPainted(true); void SplashScreen.hideAsync().catch(() => {}); }, []);
  useEffect(() => {
    if (!painted || !preferencesReady || reducedMotion) return;
    pulse.set(withRepeat(withTiming(0.82, { duration: 900, easing: Easing.inOut(Easing.ease) }), -1, true));
    return () => cancelAnimation(pulse);
  }, [painted, preferencesReady, reducedMotion, pulse]);
  useEffect(() => {
    if (!ready || !painted || !preferencesReady) return;
    opacity.set(reducedMotion ? 0 : withTiming(0, { duration: 160 }));
    const timer = setTimeout(finish, reducedMotion ? 0 : 170);
    return () => clearTimeout(timer);
  }, [ready, painted, preferencesReady, reducedMotion, opacity, finish]);
  useEffect(() => {
    const watchdog = setTimeout(finish, 8500);
    const subscription = AppState.addEventListener('change', state => { if (state !== 'active') finish(); });
    return () => { clearTimeout(watchdog); subscription.remove(); cancelAnimation(pulse); cancelAnimation(opacity); };
  }, [finish, pulse, opacity]);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  const halo = useAnimatedStyle(() => ({ opacity: 0.55 + pulse.get() * 0.35, transform: [{ scale: 0.92 + pulse.get() * 0.08 }] }));
  const icon = useAnimatedStyle(() => ({ opacity: pulse.get(), transform: [{ scale: 0.97 + pulse.get() * 0.03 }] }));
  return <Animated.View onLayout={onLayout} accessibilityViewIsModal accessibilityLabel="Opening IleOtaku" style={[styles.screen, fade]}>
    <View pointerEvents="none" style={{ position: 'absolute', width: 340, height: 340 }}><Animated.View style={halo}><Svg width={340} height={340} viewBox="0 0 340 340"><Defs><RadialGradient id="launchGlow"><Stop offset="0" stopColor="#d4a843" stopOpacity="0.2" /><Stop offset="0.6" stopColor="#8c5624" stopOpacity="0.1" /><Stop offset="1" stopColor="#0c0a07" stopOpacity="0" /></RadialGradient></Defs><Circle cx="170" cy="170" r="169" fill="url(#launchGlow)" /><Circle cx="170" cy="170" r="108" fill="none" stroke="#d4a843" strokeOpacity="0.25" strokeWidth="0.7" /><Circle cx="170" cy="170" r="132" fill="none" stroke="#d4a843" strokeOpacity="0.09" strokeWidth="0.5" /></Svg></Animated.View></View>
    <Animated.View style={icon}><BrandMark size={144} /></Animated.View>
    <View pointerEvents="none" style={{ position: 'absolute', bottom: '17%', alignItems: 'center', gap: 12 }}><View style={{ width: 28, height: 1, backgroundColor: '#d4a84377' }} /><Text style={{ color: '#f5ede0', fontSize: 16, letterSpacing: 6, fontWeight: '600' }}>ÍLÉOTAKU</Text><Text style={{ color: '#ab9981', fontSize: 10, letterSpacing: 2 }}>A WORLD WITHIN REACH</Text></View>
  </Animated.View>;
}
const styles = StyleSheet.create({
  screen: { position: 'absolute', inset: 0, zIndex: 10000, elevation: 100, backgroundColor: '#0c0a07', alignItems: 'center', justifyContent: 'center' },
});
