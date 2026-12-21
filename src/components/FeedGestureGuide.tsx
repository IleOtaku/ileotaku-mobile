import { useEffect, useState, type ComponentProps } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors, fonts as f } from '@/lib/theme';
import { MotionPressable } from './Motion';

const SEEN = 'ileotaku:feed-gesture-guide:v2';
type Icon = ComponentProps<typeof Ionicons>['name'];
export const FEED_GESTURES: { icon: Icon; title: string; detail: string }[] = [
  { icon: 'heart', title: 'Double-tap', detail: 'Like anywhere on the post' },
  { icon: 'hand-left', title: 'Press and hold', detail: 'Speed, save, download, not interested' },
  { icon: 'play-forward', title: 'Hold the left or right edge', detail: 'Play at 2× while you hold' },
  { icon: 'arrow-back', title: 'Swipe left', detail: 'Open the creator’s profile' },
  { icon: 'swap-vertical', title: 'Swipe up or down', detail: 'Next or previous post' },
  { icon: 'pause', title: 'Tap', detail: 'Pause and play' },
  { icon: 'expand', title: 'Pinch out', detail: 'Clear the screen; pinch in to bring it back' },
];

/** The feed's gestures were all there but invisible; this shows them once, the first time someone watches. */
export function FeedGestureGuide({ ready }: { ready: boolean }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!ready) return;
    let live = true;
    void AsyncStorage.getItem(SEEN).then(value => { if (live && !value) setOpen(true); }, () => {});
    return () => { live = false; };
  }, [ready]);
  function done() { setOpen(false); void AsyncStorage.setItem(SEEN, new Date().toISOString()).catch(() => {}); }
  if (!open) return null;
  return <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={done}>
    <View accessibilityViewIsModal style={styles.scrim}>
      <View style={[styles.card, { backgroundColor: c.surface + 'f2', borderColor: c.border }]}>
        <Text accessibilityRole="header" style={{ fontFamily: f.title, fontSize: 22, color: c.text }}>Your feed, your hands.</Text>
        <Text style={{ fontFamily: f.body, fontSize: 13, color: c.muted, lineHeight: 19 }}>A few moves that make watching faster.</Text>
        <View style={{ gap: 12, marginTop: 6 }}>{FEED_GESTURES.map(g => <View key={g.title} style={styles.row}>
          <View style={[styles.icon, { backgroundColor: c.gold + '1c' }]}><Ionicons name={g.icon} size={19} color={c.goldLight} /></View>
          <View style={{ flex: 1 }}><Text style={{ fontFamily: f.semibold, fontSize: 13, color: c.text }}>{g.title}</Text><Text style={{ fontFamily: f.body, fontSize: 12, color: c.muted }}>{g.detail}</Text></View>
        </View>)}</View>
        <MotionPressable accessibilityRole="button" onPress={done} style={[styles.button, { backgroundColor: c.gold }]}><Text style={{ fontFamily: f.semibold, fontSize: 14, color: c.bg }}>Got it</Text></MotionPressable>
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: '#000b', alignItems: 'center', justifyContent: 'center', padding: 22 },
  card: { width: '100%', maxWidth: 420, borderRadius: 26, borderWidth: 1, padding: 22, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  icon: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  button: { marginTop: 14, minHeight: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
