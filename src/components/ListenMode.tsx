import { useEffect, useRef, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import * as Speech from 'expo-speech';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { speechChunks, spokenText } from '@/lib/speech';
import { fonts as f } from '@/lib/theme';
import { MotionPressable } from './Motion';

const RATES = [0.75, 1, 1.25, 1.5, 2] as const;
type Palette = { text: string; muted: string; accent: string; background: string; border: string };

/**
 * Listen mode (Platinum): the phone's own voice reads the chapter aloud from the paragraph you're
 * on, moving the page along with it. Nothing is sent anywhere and it costs nothing to run.
 */
export function useListenMode(paragraphs: string[], member: boolean, onParagraph: (index: number) => void) {
  const [playing, setPlaying] = useState(false), [rate, setRate] = useState<(typeof RATES)[number]>(1), [active, setActive] = useState<number | null>(null);
  const run = useRef(0), follow = useRef(onParagraph);
  useEffect(() => { follow.current = onParagraph; }, [onParagraph]);
  useEffect(() => () => { run.current++; void Speech.stop(); }, []);

  function speakFrom(index: number, speed: number, token: number) {
    let i = index;
    while (i < paragraphs.length && !spokenText(paragraphs[i]!)) i++;
    if (token !== run.current) return;
    if (i >= paragraphs.length) { setPlaying(false); setActive(null); return; }
    setActive(i); follow.current(i);
    const pieces = speechChunks(spokenText(paragraphs[i]!));
    const say = (n: number) => {
      if (token !== run.current) return;
      if (n >= pieces.length) { speakFrom(i + 1, speed, token); return; }
      Speech.speak(pieces[n]!, { rate: speed, onDone: () => say(n + 1), onError: () => { if (token === run.current) { setPlaying(false); setActive(null); } } });
    };
    say(0);
  }
  function start(from: number) {
    if (!member) {
      Alert.alert('Listen mode is a Platinum perk', 'Have any chapter read aloud while you cook, commute or rest your eyes.', [{ text: 'Not now', style: 'cancel' }, { text: 'See Platinum', onPress: () => router.push('/pricing') }]);
      return;
    }
    const token = ++run.current;
    void Speech.stop().then(() => { setPlaying(true); speakFrom(Math.max(0, from), rate, token); });
  }
  function stop() { run.current++; void Speech.stop(); setPlaying(false); setActive(null); }
  function cycleRate() {
    const next = RATES[(RATES.indexOf(rate) + 1) % RATES.length]!;
    setRate(next);
    if (playing && active !== null) { const token = ++run.current; void Speech.stop().then(() => speakFrom(active, next, token)); }
  }
  return { playing, rate, active, start, stop, cycleRate };
}

export function ListenBar({ listen, palette: p }: { listen: ReturnType<typeof useListenMode>; palette: Palette }) {
  if (!listen.playing) return null;
  return <View style={{ position: 'absolute', left: 16, right: 16, bottom: 24, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, paddingLeft: 18, borderRadius: 24, backgroundColor: p.background, borderWidth: 1, borderColor: p.accent }}>
    <Ionicons name="headset-outline" color={p.accent} size={20} />
    <Text style={{ flex: 1, color: p.text, fontFamily: f.semibold, fontSize: 13 }}>Listening</Text>
    <MotionPressable accessibilityLabel={`Reading speed ${listen.rate} times`} onPress={listen.cycleRate} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, borderWidth: 1, borderColor: p.border }}><Text style={{ color: p.text, fontFamily: f.semibold, fontSize: 12 }}>{listen.rate}x</Text></MotionPressable>
    <MotionPressable accessibilityLabel="Stop listening" onPress={listen.stop} style={{ padding: 8, borderRadius: 18, backgroundColor: p.accent }}><Ionicons name="stop" color={p.background} size={18} /></MotionPressable>
  </View>;
}
