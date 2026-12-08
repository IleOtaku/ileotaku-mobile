import { useEffect, useEffectEvent, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import Ionicons from '@expo/vector-icons/Ionicons';
import { clock } from '@/lib/studio';
import { episodeChecks, type EpisodeFacts } from '@/lib/animationChecks';
import { useColors, fonts as f } from '@/lib/theme';

/** Plays the picked episode before it uploads, and checks length, resolution and size. */
export function EpisodeCheck({ uri, bytes, onFacts }: { uri: string; bytes?: number; onFacts?: (facts: EpisodeFacts) => void }) {
  const c = useColors();
  const player = useVideoPlayer(uri, p => { p.muted = true; p.loop = true; });
  const [facts, setFacts] = useState<EpisodeFacts | null>(null), [playing, setPlaying] = useState(false);
  const report = useEffectEvent((next: EpisodeFacts) => { setFacts(next); onFacts?.(next); });
  useEffect(() => {
    const load = player.addListener('sourceLoad', e => { const size = e.availableVideoTracks[0]?.size; report({ duration: e.duration, width: size?.width, height: size?.height, bytes }); });
    const play = player.addListener('playingChange', e => setPlaying(e.isPlaying));
    return () => { load.remove(); play.remove(); };
  }, [player, bytes]);
  const checks = facts ? episodeChecks(facts) : [];
  return <View style={{ gap: 10 }}>
    <View style={{ aspectRatio: facts?.width && facts.height ? facts.width / facts.height : 16 / 9, maxHeight: 260, borderRadius: 16, overflow: 'hidden', backgroundColor: '#000' }}>
      <VideoView player={player} nativeControls={false} contentFit="contain" surfaceType="textureView" style={{ flex: 1 }} />
      <Pressable accessibilityRole="button" accessibilityLabel={playing ? 'Pause preview' : 'Play preview'} onPress={() => { if (playing) player.pause(); else player.play(); }} style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}>
        {!playing ? <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: '#000a', alignItems: 'center', justifyContent: 'center' }}><Ionicons name="play" size={24} color="#fff" /></View> : null}
      </Pressable>
      {facts ? <Text style={{ position: 'absolute', right: 8, bottom: 8, color: '#fff', backgroundColor: '#000a', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6, fontFamily: f.semibold, fontSize: 11 }}>{clock(facts.duration).replace(/\.\d$/, '')}{facts.height ? ` · ${facts.height}p` : ''}</Text> : null}
    </View>
    {checks.map(ch => <View key={ch.text} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
      <Ionicons name={ch.level === 'ok' ? 'checkmark-circle' : ch.level === 'error' ? 'close-circle' : 'information-circle'} size={16} color={ch.level === 'ok' ? c.green : ch.level === 'error' ? c.danger : c.gold} />
      <Text style={{ flex: 1, color: c.muted, fontFamily: f.body, fontSize: 12 }}>{ch.text}</Text>
    </View>)}
  </View>;
}
