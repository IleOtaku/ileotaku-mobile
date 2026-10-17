import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVideoPlayer, VideoView } from 'expo-video';
import { GestureDetector, useExclusiveGestures, useTapGesture } from 'react-native-gesture-handler';
import { useExperience } from '@/providers/Experience';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors as c, fonts as f } from '@/lib/theme';
export function FeedVideo({ url, active, muted, onDoubleTap }: { url: string; active: boolean; muted: boolean; onDoubleTap?: () => void }) {
  const { preferences } = useExperience(), insets = useSafeAreaInsets();
  const [intent, setIntent] = useState<boolean | null>(null), [time, setTime] = useState(0), [duration, setDuration] = useState(0), [error, setError] = useState(''), [trackWidth, setTrackWidth] = useState(1);
  const paused = intent ?? !preferences.autoplay;
  const singleTap = useTapGesture({ runOnJS: true, maxDistance: 12, onActivate: () => setIntent(!paused) });
  const doubleTap = useTapGesture({ runOnJS: true, numberOfTaps: 2, maxDelay: 250, maxDistance: 12, onActivate: () => onDoubleTap?.() });
  const taps = useExclusiveGestures(doubleTap, singleTap);
  const player = useVideoPlayer(url, instance => { instance.loop = true; instance.muted = true; instance.timeUpdateEventInterval = 0.25; });
  useEffect(() => { player.muted = muted; }, [player, muted]);
  useEffect(() => { if (active && !paused) player.play(); else player.pause(); return () => player.pause(); }, [player, active, paused]);
  useEffect(() => {
    const progress = player.addListener('timeUpdate', e => setTime(e.currentTime));
    const status = player.addListener('statusChange', e => { if (e.status === 'readyToPlay') { setDuration(player.duration); setError(''); } if (e.status === 'error') setError('This clip couldn’t play. Swipe for another.'); });
    return () => { progress.remove(); status.remove(); };
  }, [player]);
  return <View style={{ flex: 1 }}><GestureDetector gesture={taps}><View accessible accessibilityRole="button" accessibilityLabel={paused ? 'Play clip' : 'Pause clip'} accessibilityHint="Tap to play or pause. Double tap the clip to like it." onAccessibilityTap={() => setIntent(!paused)} accessibilityActions={[{ name: 'activate', label: paused ? 'Play clip' : 'Pause clip' }]} onAccessibilityAction={() => setIntent(!paused)} collapsable={false} style={{ flex: 1 }}><VideoView player={player} style={{ flex: 1 }} contentFit="contain" nativeControls={false} />{paused && <View pointerEvents="none" style={{ position: 'absolute', top: '43%', alignSelf: 'center', borderRadius: 40, backgroundColor: '#0008', padding: 20 }}><Ionicons name="play" size={38} color={c.text} /></View>}{error && <Text style={{ position: 'absolute', top: '50%', alignSelf: 'center', color: c.text, fontFamily: f.body }}>{error}</Text>}</View></GestureDetector><Pressable accessibilityRole="adjustable" accessibilityLabel="Seek video" accessibilityValue={{ min: 0, max: Math.round(duration), now: Math.round(time) }} accessibilityActions={[{ name: 'increment', label: 'Forward five seconds' }, { name: 'decrement', label: 'Back five seconds' }]} onAccessibilityAction={e => { player.currentTime = Math.max(0, Math.min(duration, time + (e.nativeEvent.actionName === 'increment' ? 5 : -5))); }} onLayout={e => setTrackWidth(e.nativeEvent.layout.width)} onPress={e => { if (duration > 0) player.currentTime = Math.min(duration, Math.max(0, e.nativeEvent.locationX / trackWidth * duration)); }} style={{ height: 24, paddingTop: 10, position: 'absolute', bottom: Math.max(insets.bottom, 8), left: 0, right: 0 }}><View style={{ height: 3, backgroundColor: '#ffffff55' }}><View style={{ height: 3, backgroundColor: c.gold, width: `${Math.min(100, duration ? time / duration * 100 : 0)}%` }} /></View></Pressable></View>;
}
