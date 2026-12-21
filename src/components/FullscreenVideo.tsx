import { useEffect, useRef, useState } from 'react';
import { BackHandler, Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Slider from '@react-native-community/slider';
import { StatusBar } from 'expo-status-bar';
import { VideoView, type VideoPlayer } from 'expo-video';
import Ionicons from '@expo/vector-icons/Ionicons';
import { clock } from '@/lib/messagePresentation';
import { mutePlayer, seekPlayer } from '@/lib/playerControl';
import { fonts as f } from '@/lib/theme';

/** How the landscape frame sits on a portrait screen: turned a quarter so the phone can be held
 * sideways, sized to the screen's long side. On a screen that is already landscape it is not turned. */
export function fullscreenFrame(screen: { width: number; height: number }, turn: 1 | -1) {
  const portrait = screen.height > screen.width;
  if (!portrait) return { width: screen.width, height: screen.height, left: 0, top: 0, rotate: '0deg' };
  return {
    width: screen.height, height: screen.width,
    left: (screen.width - screen.height) / 2, top: (screen.height - screen.width) / 2,
    rotate: turn === 1 ? '90deg' : '-90deg',
  };
}

/** Which side of the frame a tap landed on, for double-tap seeking: left third back, right third forward. */
export function seekSide(x: number, width: number): -1 | 0 | 1 {
  if (!(width > 0)) return 0;
  const at = x / width;
  return at < 1 / 3 ? -1 : at > 2 / 3 ? 1 : 0;
}

/** The feed's full screen: the same player (so it carries on from the same moment), turned to
 * landscape inside the app, with sound on. Tap shows or hides the controls, double tap on either
 * side skips ten seconds, and Back (or the close button) returns to the feed exactly where it was. */
export function FullscreenVideo({ player, title, paused, onPause, close }: { player: VideoPlayer; title: string; paused: boolean; onPause: (paused: boolean) => void; close: () => void }) {
  const screen = useWindowDimensions();
  const [turn, setTurn] = useState<1 | -1>(1), [controls, setControls] = useState(true);
  const [time, setTime] = useState(player.currentTime), [duration, setDuration] = useState(Number.isFinite(player.duration) ? player.duration : 0);
  const [muted, setMuted] = useState(false), [skip, setSkip] = useState<{ side: -1 | 1; id: number } | null>(null);
  const dragging = useRef(false), lastTap = useRef(0), tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null), hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const frame = fullscreenFrame(screen, turn);

  useEffect(() => { mutePlayer(player, muted); }, [player, muted]);
  useEffect(() => {
    const sub = player.addListener('timeUpdate', event => {
      if (!dragging.current) setTime(event.currentTime);
      if (Number.isFinite(player.duration) && player.duration > 0) setDuration(player.duration);
    });
    return () => sub.remove();
  }, [player]);
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => { close(); return true; });
    return () => back.remove();
  }, [close]);
  // Controls fade away after three seconds of playing, as in any video player.
  useEffect(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    if (controls && !paused) hideTimer.current = setTimeout(() => setControls(false), 3000);
    return () => { if (hideTimer.current) clearTimeout(hideTimer.current); };
  }, [controls, paused, time]);
  useEffect(() => () => { if (tapTimer.current) clearTimeout(tapTimer.current); }, []);

  function seek(to: number) {
    const next = Math.max(0, Math.min(duration || to, to));
    seekPlayer(player, next); setTime(next);
  }
  function tap(x: number) {
    const now = Date.now();
    if (now - lastTap.current < 280) {
      lastTap.current = 0;
      if (tapTimer.current) { clearTimeout(tapTimer.current); tapTimer.current = null; }
      const side = seekSide(x, frame.width);
      if (side) { seek(player.currentTime + side * 10); setSkip({ side, id: now }); }
      return;
    }
    lastTap.current = now;
    tapTimer.current = setTimeout(() => { tapTimer.current = null; setControls(value => !value); }, 280);
  }
  useEffect(() => {
    if (!skip) return;
    const timer = setTimeout(() => setSkip(null), 650);
    return () => clearTimeout(timer);
  }, [skip]);

  return <Modal visible animationType="fade" statusBarTranslucent navigationBarTranslucent supportedOrientations={['portrait', 'landscape']} onRequestClose={close}>
    <StatusBar hidden />
    <View style={styles.backdrop}>
      <View style={{ position: 'absolute', width: frame.width, height: frame.height, left: frame.left, top: frame.top, transform: [{ rotate: frame.rotate }] }}>
        <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls={false} surfaceType="textureView" />
        <Pressable accessibilityRole="button" accessibilityLabel={controls ? 'Hide controls' : 'Show controls'} onPress={event => tap(event.nativeEvent.locationX)} style={StyleSheet.absoluteFill} />
        {skip && <View pointerEvents="none" style={[styles.skip, skip.side < 0 ? { left: '12%' } : { right: '12%' }]}><Ionicons name={skip.side < 0 ? 'play-back' : 'play-forward'} size={22} color="#fff" /><Text style={styles.small}>10s</Text></View>}
        {controls && <>
          <View pointerEvents="box-none" style={styles.top}>
            <Pressable accessibilityRole="button" accessibilityLabel="Exit full screen" onPress={close} hitSlop={10} style={styles.round}><Ionicons name="chevron-down" size={24} color="#fff" /></Pressable>
            <Text numberOfLines={1} style={[styles.title, { flex: 1 }]}>{title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Turn the picture the other way" onPress={() => setTurn(value => (value === 1 ? -1 : 1))} hitSlop={10} style={styles.round}><Ionicons name="sync-outline" size={21} color="#fff" /></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={muted ? 'Turn sound on' : 'Mute'} onPress={() => setMuted(value => !value)} hitSlop={10} style={styles.round}><Ionicons name={muted ? 'volume-mute' : 'volume-high'} size={21} color="#fff" /></Pressable>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={paused ? 'Play' : 'Pause'} onPress={() => onPause(!paused)} style={styles.play}><Ionicons name={paused ? 'play' : 'pause'} size={34} color="#fff" /></Pressable>
          <View style={styles.bottom}>
            <Text style={styles.time}>{clock(time)}</Text>
            <Slider accessibilityLabel="Seek" style={{ flex: 1, height: 40 }} minimumValue={0} maximumValue={Math.max(duration, 1)} value={time} minimumTrackTintColor="#fff" maximumTrackTintColor="#ffffff55" thumbTintColor="#fff"
              onSlidingStart={() => { dragging.current = true; setControls(true); }} onValueChange={setTime} onSlidingComplete={value => { seek(value); dragging.current = false; }} />
            <Text style={styles.time}>{clock(duration)}</Text>
          </View>
        </>}
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#000' },
  top: { position: 'absolute', top: 14, left: 18, right: 18, flexDirection: 'row', alignItems: 'center', gap: 10 },
  round: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0008' },
  title: { color: '#fff', fontFamily: f.semibold, fontSize: 14, textShadowColor: '#000', textShadowRadius: 6 },
  play: { position: 'absolute', top: '50%', left: '50%', width: 68, height: 68, marginLeft: -34, marginTop: -34, borderRadius: 34, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0009' },
  bottom: { position: 'absolute', left: 22, right: 22, bottom: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  time: { color: '#fff', fontFamily: f.semibold, fontSize: 12, fontVariant: ['tabular-nums'], minWidth: 42, textAlign: 'center' },
  skip: { position: 'absolute', top: '42%', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 24, backgroundColor: '#0009' },
  small: { color: '#fff', fontFamily: f.semibold, fontSize: 13 },
});
