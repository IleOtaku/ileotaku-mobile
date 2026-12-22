import { useEffect, useState, type ComponentProps } from 'react';
import { Keyboard, Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type Tabs } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFeedModes } from '@/lib/feedModes';
import { useSession } from '@/providers/Session';
import { useSocial } from '@/providers/Social';
import { useColors, fonts as f } from '@/lib/theme';
import { Avatar } from './Avatar';
import { CreateSheet } from './CreateSheet';
import { MotionPressable } from './Motion';

type NavigationProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];
type Icon = ComponentProps<typeof Ionicons>['name'];
const TABS: Record<string, { label: string; icon: Icon; active: Icon }> = {
  index: { label: 'Home', icon: 'planet-outline', active: 'planet' },
  feed: { label: 'Watch', icon: 'play-circle-outline', active: 'play-circle' },
  animations: { label: 'Anime', icon: 'film-outline', active: 'film' },
  library: { label: 'Library', icon: 'book-outline', active: 'book' },
  profile: { label: 'You', icon: 'person-outline', active: 'person' },
};
export const TAB_BAR_HEIGHT = 58;

/**
 * The app's one navigation bar: five places (Home, Watch, Anime, Library, You) and a Create button, always one tap
 * away (it replaced a floating launcher that needed two taps for every switch). It goes dark over
 * the Watch feed, and steps aside for the keyboard and the feed's Clear display.
 */
export function TabBar({ state, descriptors, emitter, navigateToTab }: NavigationProps) {
  const c = useColors(), insets = useSafeAreaInsets(), { clear } = useFeedModes();
  const { user, profile } = useSession(), { unread, alerts } = useSocial();
  const [keyboard, setKeyboard] = useState(false), [creating, setCreating] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboard(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  const current = state.routes[state.index]?.name;
  const onFeed = current === 'feed';
  if (keyboard || (onFeed && clear)) return <CreateSheet open={creating} close={() => setCreating(false)} />;
  const go = (index: number) => {
    const route = state.routes[index];
    if (!route) return;
    const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (state.index !== index && !event.defaultPrevented) navigateToTab(route.key);
  };
  const tint = onFeed ? '#ffffff' : c.text, idle = onFeed ? '#ffffff99' : c.dim;
  const item = (index: number) => {
    const route = state.routes[index];
    const tab = route && TABS[route.name];
    if (!route || !tab) return null;
    const selected = state.index === index, color = selected ? (onFeed ? '#fff' : c.goldLight) : idle;
    const badge = route.name === 'index' && unread + alerts > 0;
    const label = descriptors[route.key]?.options.title ?? tab.label;
    return <MotionPressable key={route.key} accessibilityRole="tab" accessibilityState={{ selected }} accessibilityLabel={badge ? `${label}, ${unread + alerts} new` : label} onPress={() => go(index)} style={styles.item}>
      {route.name === 'profile' && user
        ? <View style={[styles.avatarRing, { borderColor: selected ? color : 'transparent' }]}><Avatar name={profile?.displayName ?? 'You'} uri={profile?.photoURL} size={24} /></View>
        : <Ionicons name={selected ? tab.active : tab.icon} size={24} color={color} />}
      {badge && <View style={[styles.badge, { backgroundColor: c.clay, borderColor: onFeed ? '#000' : c.bg }]} />}
      <Text maxFontSizeMultiplier={1.15} numberOfLines={1} style={[styles.label, { color, fontFamily: selected ? f.semibold : f.body }]}>{label}</Text>
    </MotionPressable>;
  };
  return <>
    <View accessibilityRole="tablist" style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 6), paddingLeft: insets.left, paddingRight: insets.right, backgroundColor: onFeed ? '#000' : c.bg, borderTopColor: onFeed ? '#ffffff14' : c.border }]}>
      {item(0)}{item(1)}{item(2)}
      <MotionPressable accessibilityRole="button" accessibilityLabel="Create" accessibilityHint="Post a video, a moment, a story or a new chapter." onPress={() => setCreating(true)} style={styles.item}>
        <LinearGradient colors={[c.goldLight, c.gold, c.clay]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.create}><Ionicons name="add" size={26} color={c.bg} /></LinearGradient>
        <Text maxFontSizeMultiplier={1.15} style={[styles.label, { color: tint, opacity: 0.85 }]}>Create</Text>
      </MotionPressable>
      {item(3)}{item(4)}
    </View>
    <CreateSheet open={creating} close={() => setCreating(false)} />
  </>;
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'stretch', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 6 },
  item: { flex: 1, minHeight: TAB_BAR_HEIGHT - 8, alignItems: 'center', justifyContent: 'center', gap: 3 },
  label: { fontSize: 10, letterSpacing: 0.2 },
  create: { width: 46, height: 30, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  avatarRing: { borderWidth: 1.5, borderRadius: 16, padding: 1.5 },
  badge: { position: 'absolute', top: 4, right: '30%', width: 9, height: 9, borderRadius: 5, borderWidth: 1.5 },
});
