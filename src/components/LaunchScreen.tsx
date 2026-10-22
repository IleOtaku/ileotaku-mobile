import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import * as SplashScreen from 'expo-splash-screen';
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
  const icon = useAnimatedStyle(() => ({ opacity: pulse.get(), transform: [{ scale: 0.97 + pulse.get() * 0.03 }] }));
  return <Animated.View onLayout={onLayout} accessibilityViewIsModal accessibilityLabel="Opening IleOtaku" style={[styles.screen, fade]}>
    <Animated.View style={icon}><BrandMark size={144} /></Animated.View>
  </Animated.View>;
}
const styles = StyleSheet.create({
  screen: { position: 'absolute', inset: 0, zIndex: 10000, elevation: 100, backgroundColor: '#0c0a07', alignItems: 'center', justifyContent: 'center' },
});
