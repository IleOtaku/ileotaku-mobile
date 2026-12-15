import { useEffect, useRef, useState } from 'react';
import { AppState, Linking, Modal, Platform, Text, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import Ionicons from '@expo/vector-icons/Ionicons';
import { api } from '@/lib/api';
import { CHECK_EVERY_MS, DISMISSED_KEY, downloadUrl, installedVersionCode, parseVersionInfo, updateState, type UpdateState } from '@/lib/appUpdate';
import { storeDistribution } from '@/lib/distribution';
import { useColors, fonts as f } from '@/lib/theme';
import { BrandMark } from '@/components/BrandMark';
import { Button, type } from '@/components/ui';
import { MotionPressable } from '@/components/Motion';

/** The app checks only where nobody else updates it: the Android APK from ileotaku.com. */
const enabled = Platform.OS === 'android' && !storeDistribution;

/**
 * "A new version is out": a slim banner at the top when ileotaku.com has a newer build, which
 * goes away until the next release if dismissed; or a full screen when this build is too old to
 * work with the server. Checks on open and when the app comes back, at most every six hours.
 */
export function UpdatePrompt() {
  const c = useColors(), insets = useSafeAreaInsets();
  const [state, setState] = useState<UpdateState>({ kind: 'none' });
  const lastCheck = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const check = () => {
      if (Date.now() - lastCheck.current < CHECK_EVERY_MS) return;
      lastCheck.current = Date.now();
      void Promise.all([api<unknown>('/api/app/version', undefined, false), AsyncStorage.getItem(DISMISSED_KEY).catch(() => null)]).then(
        ([raw, dismissed]) => { if (live) setState(updateState(installedVersionCode(Application.nativeBuildVersion), parseVersionInfo(raw), dismissed ? Number(dismissed) : null)); },
        () => { lastCheck.current = 0; }, // offline: try again next time the app comes back
      );
    };
    check();
    const sub = AppState.addEventListener('change', next => { if (next === 'active') check(); });
    return () => { live = false; sub.remove(); };
  }, []);

  const update = () => { void Linking.openURL(downloadUrl()).catch(() => {}); };
  const dismiss = () => {
    if (state.kind !== 'available') return;
    void AsyncStorage.setItem(DISMISSED_KEY, String(state.versionCode)).catch(() => {});
    setState({ kind: 'none' });
  };

  if (state.kind === 'required') return <Modal visible statusBarTranslucent animationType="fade" onRequestClose={() => {}}>
    <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 16 }}>
      <BrandMark size={56} />
      <Text style={[type.heading, { textAlign: 'center' }]}>Time for the new IleOtaku</Text>
      <Text style={[type.body, { textAlign: 'center' }]}>This version can’t connect any more. Version {state.version} is ready on ileotaku.com. Download it and tap Install; your account, chats and library stay just as they are.</Text>
      <Button title="Download the update" onPress={update} style={{ alignSelf: 'stretch' }} />
    </View>
  </Modal>;

  if (state.kind !== 'available') return null;
  return <Animated.View entering={FadeInUp.springify().damping(18).reduceMotion(ReduceMotion.System)} exiting={FadeOutUp.reduceMotion(ReduceMotion.System)}
    style={{ position: 'absolute', left: 12, right: 12, top: insets.top + 8, zIndex: 50, elevation: 12, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, paddingLeft: 14, borderRadius: 18, backgroundColor: c.surface, borderWidth: 1, borderColor: `${c.gold}66`, shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } }}>
    <Ionicons name="sparkles" size={18} color={c.gold} />
    <View style={{ flex: 1 }} accessible accessibilityRole="text">
      <Text style={{ fontFamily: f.title, color: c.text, fontSize: 14 }}>A new IleOtaku is out</Text>
      <Text style={[type.small, { fontSize: 11 }]}>Version {state.version} · install it over this one</Text>
    </View>
    <MotionPressable accessibilityRole="button" accessibilityLabel={`Download version ${state.version}`} onPress={update} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: c.gold }}>
      <Text style={{ fontFamily: f.title, color: c.bg, fontSize: 13 }}>Update</Text>
    </MotionPressable>
    <MotionPressable accessibilityRole="button" accessibilityLabel="Not now" onPress={dismiss} hitSlop={10} style={{ padding: 4 }}>
      <Ionicons name="close" size={18} color={c.muted} />
    </MotionPressable>
  </Animated.View>;
}
