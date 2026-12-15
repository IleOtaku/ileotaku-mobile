import { useMemo } from 'react';
import { SocialShortcuts } from './SocialShortcuts';
import { AnimationShortcut } from './animation/AnimationShortcut';
import { AmbientOrbits } from './AmbientOrbits';
import { BrandMark } from './BrandMark';
import { useEffect, useState, type ComponentProps } from 'react';
import { AppState, Keyboard, Modal, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, type Tabs } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useExperience } from '@/providers/Experience';
import { setWorldsOpen } from '@/lib/worlds';
import { useFeedModes } from '@/lib/feedModes';
import { type Colors, displaySize, useColors, fonts as f } from '@/lib/theme';
import { MotionPressable, Reveal } from './Motion';
import { Label, type } from './ui';

type NavigationProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];
const createWorlds = (c: Colors) => [
  { route: 'index', label: 'Discover', detail: 'Find your next obsession.', icon: 'planet-outline', number: '01', accent: c.goldLight, background: '#302315' },
  { route: 'feed', label: 'Watch', detail: 'A fresh perspective. One swipe away.', icon: 'play-outline', number: '02', accent: '#eaa28a', background: '#321d1a' },
  { route: 'library', label: 'Library', detail: 'The worlds you keep.', icon: 'book-outline', number: '03', accent: '#a7c9b1', background: '#182a23' },
  { route: 'profile', label: 'You', detail: 'Your corner of the universe.', icon: 'finger-print-outline', number: '04', accent: '#bdb1e8', background: '#251f35' },
] as const;
type World = ReturnType<typeof createWorlds>[number];

/** The navigator owns history and screen state; its only visible control is this launcher. */
export function WorldsNavigation({ state, descriptors, emitter, navigateToTab }: NavigationProps) {
  const c = useColors();
  const worlds = useMemo(() => createWorlds(c), [c]);
  const styles = useMemo(() => createStyles(c), [c]);

  const [open, setOpen] = useState(false), [keyboard, setKeyboard] = useState(false), { clear } = useFeedModes();
  const { reducedMotion } = useExperience(), insets = useSafeAreaInsets(), { height, width } = useWindowDimensions();
  const current = state.routes[state.index]?.name;
  const navigation = descriptors[state.routes[state.index]?.key ?? '']?.navigation;
  useEffect(() => { setWorldsOpen(open); return () => setWorldsOpen(false); }, [open]);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    const app = AppState.addEventListener('change', value => { if (value !== 'active') setOpen(false); });
    const blur = navigation?.addListener('blur', () => setOpen(false));
    return () => { show.remove(); hide.remove(); app.remove(); blur?.(); };
  }, [navigation]);
  function choose(world: World) {
    const route = state.routes.find(route => route.name === world.route);
    if (!route) return;
    const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (event.defaultPrevented) return;
    setOpen(false);
    if (route.name !== current) navigateToTab(route.key);
  }
  const compact = height < 760;
  return <>
    {!keyboard && !clear && <View pointerEvents="box-none" style={[styles.launcherPosition, { bottom: Math.max(insets.bottom, 12) + 14, right: Math.max(insets.right, 0) + 20 }]}>
      <MotionPressable accessibilityLabel="Open IleOtaku worlds" accessibilityHint="Switch between Discover, Watch, Library and You, or open Clip Studio." accessibilityState={{ expanded: open }} aria-expanded={open} onPress={() => { Keyboard.dismiss(); setOpen(true); }} style={styles.launcher}>
        <LinearGradient pointerEvents="none" colors={['#352918', '#17120d', '#0c0a07']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <View pointerEvents="none" style={styles.launcherRing} /><BrandMark size={28} /><Text maxFontSizeMultiplier={1.1} style={styles.launcherLabel}>Worlds</Text>
      </MotionPressable>
    </View>}
    <Modal visible={open} transparent animationType={reducedMotion ? 'none' : 'fade'} presentationStyle="overFullScreen" statusBarTranslucent navigationBarTranslucent onRequestClose={() => setOpen(false)}>
      <View accessibilityViewIsModal style={styles.canvas}>
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
          <LinearGradient colors={['#392817', '#15110e', c.bg]} locations={[0, 0.38, 1]} start={{ x: 1, y: 0 }} end={{ x: 0, y: 0.8 }} style={StyleSheet.absoluteFill} />
          <AmbientOrbits active={open} />
        </View>
        <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom', 'left', 'right']}>
          <View style={styles.menuHeader}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}><BrandMark size={32} /><Text style={styles.wordmark}>ÍLÉOTAKU</Text></View><View style={{ flexDirection: 'row', gap: 8 }}><MotionPressable accessibilityLabel="App preferences" onPress={() => { setOpen(false); router.push('/settings'); }} style={styles.close}><Ionicons name="options-outline" size={21} color={c.goldLight} /></MotionPressable><MotionPressable accessibilityLabel="Close worlds" onPress={() => setOpen(false)} style={styles.close}><Ionicons name="close" size={23} color={c.text} /></MotionPressable></View></View>
          <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={styles.menuContent}>
            <Reveal style={{ gap: 10 }}><Label>FOLLOW YOUR CURIOSITY</Label><Text accessibilityRole="header" maxFontSizeMultiplier={1.1} style={[styles.headline, { fontSize: displaySize(compact ? 46 : 56, width), lineHeight: displaySize(compact ? 50 : 59, width) }]}>Where to{ '\n' }next<Text style={{ color: c.goldLight }}>?</Text></Text></Reveal>
            <View style={{ gap: 12 }}>
              {[worlds.slice(0, 2), worlds.slice(2)].map((row, index) => <View key={index} style={{ flexDirection: 'row', gap: 12 }}>{row.map((world, column) => <Reveal key={world.route} delay={45 + (index * 2 + column) * 35} style={{ flex: 1, marginTop: column ? 18 : 0 }}><WorldCard world={world} selected={current === world.route} compact={compact} onPress={() => choose(world)} /></Reveal>)}</View>)}
            </View>
            <SocialShortcuts beforeNavigate={() => setOpen(false)} /><AnimationShortcut beforeNavigate={() => setOpen(false)} /><Reveal delay={160}><MotionPressable accessibilityLabel="Open the video editor" onPress={() => { setOpen(false); router.push('/video-editor'); }} style={styles.studio}>
              <View style={styles.studioIcon}><Ionicons name="add" size={29} color={c.goldLight} /></View><View style={{ flex: 1, gap: 4 }}><Text style={styles.studioTitle}>Make something.</Text><Text style={type.small}>Cut clips, add text and music, post to the feed.</Text></View><Ionicons name="arrow-up-right-box-outline" size={21} color={c.goldLight} />
            </MotionPressable></Reveal>
            <Text style={[type.small, { color: c.dim, textAlign: 'center', paddingVertical: 4 }]}>A place for every part of you.</Text>
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  </>;
}

function WorldCard({ world, selected, compact, onPress }: { world: World; selected: boolean; compact: boolean; onPress: () => void }) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);

  return <MotionPressable accessibilityLabel={`Go to ${world.label}`} accessibilityState={{ selected }} aria-pressed={selected} onPress={onPress} style={[styles.world, { minHeight: compact ? 144 : 162, ...(compact ? { padding: 16, gap: 16 } : {}), borderColor: selected ? world.accent : '#ffffff15' }]}>
    <LinearGradient pointerEvents="none" colors={[world.background, '#12110f']} style={StyleSheet.absoluteFill} />
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Ionicons name={world.icon} size={28} color={world.accent} />{selected ? <Ionicons name="checkmark-circle" size={18} color={world.accent} /> : <Text style={{ color: '#ffffff45', fontFamily: f.semibold, fontSize: 10 }}>{world.number}</Text>}</View>
    <View style={{ gap: 6 }}><Text style={{ fontFamily: f.title, fontSize: 21, color: c.text }}>{world.label}</Text><Text style={{ fontFamily: f.body, fontSize: 11, lineHeight: 17, color: '#c2b8a9' }}>{world.detail}</Text></View>
  </MotionPressable>;
}

const createStyles = (c: Colors) => StyleSheet.create({
  launcherPosition: { position: 'absolute', zIndex: 20 },
  launcher: { width: 58, minHeight: 58, paddingVertical: 7, borderRadius: 21, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', gap: 1, borderWidth: 1, borderColor: '#f8dc9390', shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
  launcherRing: { position: 'absolute', width: 82, height: 82, borderRadius: 41, borderWidth: 1, borderColor: c.gold + '33', left: 20, top: -27, transform: [{ rotate: '24deg' }] },
  launcherLabel: { fontFamily: f.semibold, fontSize: 9, color: c.goldLight, letterSpacing: 0.4 },
  canvas: { flex: 1, backgroundColor: c.bg },
  menuHeader: { paddingHorizontal: 24, paddingTop: 10, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  wordmark: { color: c.goldLight, fontFamily: f.title, fontSize: 13, letterSpacing: 3 },
  close: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#ffffff0b', borderWidth: 1, borderColor: '#ffffff20', alignItems: 'center', justifyContent: 'center' },
  menuContent: { paddingHorizontal: 24, paddingTop: 18, paddingBottom: 20, gap: 22, maxWidth: 620, width: '100%', alignSelf: 'center' },
  headline: { color: c.text, fontFamily: f.title, fontSize: 56, lineHeight: 59, letterSpacing: -2 },
  world: { overflow: 'hidden', borderRadius: 24, borderWidth: 1, padding: 18, gap: 24, justifyContent: 'space-between', flex: 1 },
  studio: { padding: 18, borderRadius: 24, borderWidth: 1, borderColor: c.gold + '55', flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: c.gold + '0a', minHeight: 88 },
  studioIcon: { width: 44, height: 44, borderRadius: 16, borderWidth: 1, borderColor: c.gold + '66', backgroundColor: c.gold + '14', alignItems: 'center', justifyContent: 'center' },
  studioTitle: { fontFamily: f.title, fontSize: 17, color: c.goldLight },
});

