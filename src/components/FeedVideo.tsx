import { useMemo , useEffect, useRef, useState } from 'react';
import { ActivityIndicator, DeviceEventEmitter, Pressable, StyleSheet, Text, View } from 'react-native';
import Slider from '@react-native-community/slider';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVideoPlayer, VideoView } from 'expo-video';
import { GestureDetector, useExclusiveGestures, useTapGesture } from 'react-native-gesture-handler';
import { useExperience } from '@/providers/Experience';
import Ionicons from '@expo/vector-icons/Ionicons';
import { clock } from '@/lib/messagePresentation';
import { type Colors, useColors, fonts as f } from '@/lib/theme';
import { MotionPressable } from './Motion';
export function FeedVideo({ url, active, muted, onDoubleTap, onSeeking, onProgress }: { url: string; active: boolean; muted: boolean; onDoubleTap?: () => void; onSeeking?: (value: boolean) => void; onProgress?: (time: number, duration: number) => void }) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);

  const { preferences, haptic } = useExperience(), insets = useSafeAreaInsets();
  const [intent, setIntent] = useState<boolean | null>(null), [time, setTime] = useState(0), [duration, setDuration] = useState(0), [error, setError] = useState(''), [loading, setLoading] = useState(true);
  const [seeking, setSeeking] = useState(false), [speed, setSpeed] = useState(1), [fit, setFit] = useState<'contain' | 'cover'>('contain'), [tools, setTools] = useState(false), [boosting, setBoosting] = useState(false);
  const dragging = useRef(false), currentActive = useRef(active), progressRef = useRef(onProgress);
  useEffect(() => { currentActive.current = active; }, [active]);
  useEffect(() => { progressRef.current = onProgress; }, [onProgress]);
  const paused = intent ?? !preferences.autoplay;
  const player = useVideoPlayer(url, instance => { instance.loop = true; instance.muted = muted || !active; instance.timeUpdateEventInterval = 0.2; });
  useEffect(() => { const listener = DeviceEventEmitter.addListener('ileotaku:media-interruption', () => { player.pause(); setIntent(true); }); return () => listener.remove(); }, [player]);
  const singleTap = useTapGesture({ runOnJS: true, maxDistance: 12, onActivate: () => setIntent(!paused) });
  const doubleTap = useTapGesture({ runOnJS: true, numberOfTaps: 2, maxDelay: 250, maxDistance: 12, onActivate: () => onDoubleTap?.() });
  const taps = useExclusiveGestures(doubleTap, singleTap);
  useEffect(() => { player.muted = muted || !active; }, [player, muted, active]);
  useEffect(() => { player.playbackRate = boosting ? 2 : speed; }, [player, speed, boosting]);
  useEffect(() => { if (active && !paused && !seeking) player.play(); else player.pause(); return () => player.pause(); }, [player, active, paused, seeking]);
  useEffect(() => { if (!active) { dragging.current = false; onSeeking?.(false); void Promise.resolve().then(() => { setSeeking(false); setBoosting(false); }); } }, [active, onSeeking]);
  useEffect(() => () => { onSeeking?.(false); }, [onSeeking]);
  useEffect(() => {
    const progress = player.addListener('timeUpdate', event => { if (!dragging.current) setTime(event.currentTime); if (player.duration > 0) setDuration(Number.isFinite(player.duration) ? player.duration : 0); if (!dragging.current && currentActive.current && Number.isFinite(player.duration) && player.duration > 0) progressRef.current?.(event.currentTime, player.duration); });
    const status = player.addListener('statusChange', event => { setLoading(event.status === 'loading'); if (event.status === 'readyToPlay') { setDuration(Number.isFinite(player.duration) ? player.duration : 0); setError(''); } if (event.status === 'error') { setError('This clip couldn’t play.'); setLoading(false); } });
    return () => { progress.remove(); status.remove(); };
  }, [player]);
  function seek(value: number) { const next = Math.max(0, Math.min(duration, value)); player.currentTime = next; setTime(next); }
  return <View style={{ flex: 1 }}>
    <GestureDetector gesture={taps}><View accessible accessibilityRole="button" accessibilityLabel={paused ? 'Play clip' : 'Pause clip'} accessibilityHint="Tap to play or pause. Double tap to like." onAccessibilityTap={() => setIntent(!paused)} collapsable={false} style={{ flex: 1 }}><VideoView player={player} style={{ flex: 1 }} contentFit={fit} nativeControls={false} />{paused && !error && <View pointerEvents="none" style={styles.center}><Ionicons name="play" size={38} color={c.text} /></View>}{loading && active && <ActivityIndicator style={styles.center} color={c.gold} />}</View></GestureDetector>
    {error ? <View style={[styles.center, { gap: 12 }]}><Text style={{ color: c.text }}>{error}</Text><MotionPressable accessibilityLabel="Retry clip" onPress={() => { setLoading(true); setError(''); void player.replaceAsync(url).then(() => { if (currentActive.current && !paused) player.play(); }).catch(() => setError('This clip couldn’t play.')); }}><Text style={{ color: c.gold }}>Try again</Text></MotionPressable></View> : null}
    <View style={{ position: 'absolute', left: 82, right: 92, bottom: Math.max(insets.bottom, 8) + 22, gap: 4 }}>
      {tools && <View style={styles.tools}>{[-10, 10].map(offset => <MotionPressable key={offset} accessibilityLabel={offset < 0 ? 'Back ten seconds' : 'Forward ten seconds'} onPress={() => { seek(time + offset); haptic(); }} style={styles.tool}><Ionicons name={offset < 0 ? 'play-back' : 'play-forward'} size={17} color={c.text} /><Text style={styles.mini}>10</Text></MotionPressable>)}<MotionPressable accessibilityLabel={`Playback speed ${speed}. Change speed`} onPress={() => { const speeds = [0.5, 1, 1.25, 1.5, 2]; setSpeed(speeds[(speeds.indexOf(speed) + 1) % speeds.length] ?? 1); }} style={styles.tool}><Text style={styles.mini}>{speed}×</Text></MotionPressable><MotionPressable accessibilityLabel="Change clip fit" onPress={() => setFit(fit === 'cover' ? 'contain' : 'cover')} style={styles.tool}><Ionicons name={fit === 'cover' ? 'contract-outline' : 'expand-outline'} size={18} color={c.text} /></MotionPressable></View>}
      {(tools || seeking) && <View pointerEvents="none" style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={styles.time}>{clock(time)}</Text><Text style={styles.time}>{clock(duration)}</Text></View>}
      <Slider accessibilityLabel="Seek clip" minimumValue={0} maximumValue={Math.max(duration, 1)} value={time} disabled={!duration || !!error} minimumTrackTintColor={c.goldLight} maximumTrackTintColor="#ffffff45" thumbTintColor={seeking ? c.text : c.goldLight} style={{ height: 38, marginHorizontal: -12 }} onSlidingStart={() => { dragging.current = true; setSeeking(true); setTools(true); onSeeking?.(true); player.pause(); haptic(); }} onValueChange={setTime} onSlidingComplete={value => { seek(value); dragging.current = false; setSeeking(false); onSeeking?.(false); }} />
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel="Playback tools. Hold for double speed" onPress={() => setTools(!tools)} onLongPress={() => { setBoosting(true); haptic(); }} onPressOut={() => setBoosting(false)} style={[styles.tool, { position: 'absolute', bottom: Math.max(insets.bottom, 8) + 24, left: 18, width: 54, backgroundColor: boosting ? c.gold : '#15110ed9' }]}><Text style={[styles.mini, { color: boosting ? c.bg : c.goldLight }]}>{boosting ? '2×' : `${speed}×`}</Text></Pressable>
  </View>;
}
const createStyles = (c: Colors) => StyleSheet.create({ center: { position: 'absolute', top: '43%', alignSelf: 'center', borderRadius: 32, backgroundColor: '#0009', padding: 20, alignItems: 'center' }, tools: { flexDirection: 'row', alignSelf: 'flex-start', backgroundColor: '#15110eea', borderRadius: 22, borderWidth: 1, borderColor: '#ffffff18', padding: 3 }, tool: { minWidth: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 3 }, mini: { fontFamily: f.semibold, color: c.text, fontSize: 12 }, time: { fontFamily: f.semibold, color: c.text, fontSize: 11, fontVariant: ['tabular-nums'] } });
