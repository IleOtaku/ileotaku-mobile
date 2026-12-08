import { useCallback, useEffect, useState } from 'react';
import { Alert, AppState, RefreshControl, ScrollView, Share, Text, View } from 'react-native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';
import { useSession } from '@/providers/Session';
import { useExperience } from '@/providers/Experience';
import { useLoad } from '@/hooks/useLoad';
import { useOwnBlocks } from '@/hooks/useOwnBlocks';
import { getSound, isFavoriteSound, postsUsingSound, setSoundFavorite } from '@/lib/discovery';
import { readableError, safeMediaUrl } from '@/lib/policy';
import { useColors, fonts as f } from '@/lib/theme';
import { Busy, Notice, type } from '@/components/ui';
import { MotionPressable } from '@/components/Motion';
import { HeartBurst } from '@/components/HeartBurst';
import { PostGrid } from '@/components/discovery/PostGrid';
import { Equaliser, Vinyl } from '@/components/discovery/Vinyl';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** A sound's own page: the record turns while you preview it, and every post using it sits below. */
export default function SoundPage() {
  const { id } = useLocalSearchParams<{ id: string }>(), c = useColors(), { user } = useSession(), { haptic, reducedMotion } = useExperience();
  const blocks = useOwnBlocks(user?.uid);
  const load = useLoad(async () => {
    const [sound, posts] = await Promise.all([getSound(id), postsUsingSound(id)]);
    return { sound, posts };
  }, id);
  const sound = load.data?.sound, url = safeMediaUrl(sound?.url);
  const player = useAudioPlayer(url ?? null, { updateInterval: 250 }), status = useAudioPlayerStatus(player);
  const [favourite, setFavourite] = useState<boolean | null>(null), [burst, setBurst] = useState(0), [refreshing, setRefreshing] = useState(false);
  const uid = user?.uid;
  useEffect(() => {
    if (!uid) return;
    let live = true;
    isFavoriteSound(uid, id).then(on => { if (live) setFavourite(on); }).catch(() => {});
    return () => { live = false; };
  }, [id, uid]);
  useEffect(() => { const sub = AppState.addEventListener('change', s => { if (s !== 'active') player.pause(); }); return () => sub.remove(); }, [player]);
  useFocusEffect(useCallback(() => () => { try { player.pause(); } catch { /* released */ } }, [player]));
  if (load.error && !load.data) return <Notice title="This sound couldn’t open." detail={load.error} action="Try again" onAction={load.reload} />;
  if (!load.data) return <Busy />;
  if (!sound) return <Notice title="This sound isn’t available." detail="It may have been removed by its creator." />;
  const posts = load.data.posts.filter(p => !blocks.ids.has(p.uid));
  const playing = status.playing, duration = status.duration || sound.duration || 0;
  function toggle() {
    if (!url) return;
    haptic();
    if (playing) player.pause();
    else { if (duration && status.currentTime >= duration - 0.3) player.seekTo(0); player.play(); }
  }
  async function favouriteToggle() {
    if (!uid) { router.push('/auth'); return; }
    const next = !favourite;
    setFavourite(next); haptic(next ? 'success' : undefined); if (next) setBurst(b => b + 1);
    try { await setSoundFavorite(uid, id, next); } catch (e) { setFavourite(!next); Alert.alert('Couldn’t update favourites', readableError(e)); }
  }
  const byline = sound.isSong ? sound.artist || 'Unknown artist' : `Original sound · ${sound.uploaderName || 'a creator'}`;
  return <ScrollView contentContainerStyle={{ paddingBottom: 80 }} refreshControl={<RefreshControl tintColor={c.gold} refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load.reload().finally(() => setRefreshing(false)); }} />}>
    <LinearGradient colors={['#d4a84333', c.bg]} style={{ alignItems: 'center', paddingTop: 30, paddingBottom: 26, paddingHorizontal: 24, gap: 18 }}>
      <MotionPressable feedback={false} accessibilityLabel={playing ? 'Pause preview' : 'Play preview'} disabled={!url} onPress={toggle} style={{ alignItems: 'center', justifyContent: 'center' }}>
        <Vinyl size={200} art={sound.albumArt} spinning={playing} tilt={reducedMotion ? 0 : 28} accent={c.gold} />
        <View pointerEvents="none" style={{ position: 'absolute', width: 54, height: 54, borderRadius: 27, backgroundColor: '#000a', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#ffffff33' }}><Ionicons name={playing ? 'pause' : 'play'} size={24} color="#fff" /></View>
      </MotionPressable>
      <Animated.View entering={FadeInDown.springify().damping(16).reduceMotion(ReduceMotion.System)} style={{ alignItems: 'center', gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Equaliser playing={playing} color={c.gold} /><Text style={[type.heading, { textAlign: 'center' }]} numberOfLines={2}>{sound.title}</Text></View>
        <MotionPressable disabled={sound.isSong || !sound.uploadedBy} onPress={() => router.push({ pathname: '/creator/[uid]', params: { uid: sound.uploadedBy } })}><Text style={[type.body, { textAlign: 'center' }]}>{byline}</Text></MotionPressable>
        <Text style={type.small}>{(sound.usageCount || posts.length).toLocaleString()} post{(sound.usageCount || posts.length) === 1 ? '' : 's'}{duration ? ` · ${clock(status.currentTime)} / ${clock(duration)}` : ''}</Text>
      </Animated.View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View>
          <MotionPressable accessibilityLabel={favourite ? 'Remove from favourite sounds' : 'Add to favourite sounds'} accessibilityState={{ selected: !!favourite }} onPress={() => { void favouriteToggle(); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 14, backgroundColor: favourite ? c.gold : c.surface, borderWidth: 1, borderColor: favourite ? c.gold : c.border }}>
            <Ionicons name={favourite ? 'bookmark' : 'bookmark-outline'} size={17} color={favourite ? c.bg : c.text} /><Text style={{ color: favourite ? c.bg : c.text, fontFamily: f.title, fontSize: 14 }}>{favourite ? 'Favourited' : 'Add to favourites'}</Text>
          </MotionPressable>
          {burst > 0 && <View pointerEvents="none" style={{ position: 'absolute', left: -20, top: -40 }}><HeartBurst key={burst} size={130} /></View>}
        </View>
        <MotionPressable accessibilityLabel="Share this sound" onPress={() => { void Share.share({ message: `${sound.title} on IleOtaku: https://ileotaku.com/sound/${sound.id}` }); }} style={{ padding: 12, borderRadius: 14, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}><Ionicons name="share-outline" size={19} color={c.text} /></MotionPressable>
        {!!safeMediaUrl(sound.spotifyUrl) && <MotionPressable accessibilityLabel="Open in Spotify" onPress={() => { void openBrowserAsync(sound.spotifyUrl!); }} style={{ padding: 12, borderRadius: 14, backgroundColor: '#1db95422', borderWidth: 1, borderColor: '#1db95466' }}><Text style={{ color: '#1db954', fontFamily: f.title, fontSize: 13 }}>Spotify</Text></MotionPressable>}
      </View>
    </LinearGradient>
    <View style={{ paddingHorizontal: 3 }}><PostGrid posts={posts} empty="No posts use this sound yet." /></View>
  </ScrollView>;
}
