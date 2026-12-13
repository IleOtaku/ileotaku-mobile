import { RefreshControl, ScrollView, Text, View } from 'react-native';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSession } from '@/providers/Session';
import { useLoad } from '@/hooks/useLoad';
import { favoriteSounds, followedTags } from '@/lib/discovery';
import { useColors, fonts as f } from '@/lib/theme';
import { Busy, Label, Notice, type } from '@/components/ui';
import { MotionPressable, Reveal } from '@/components/Motion';
import { Vinyl } from '@/components/discovery/Vinyl';

/** The sounds you saved and the hashtags you follow, shared with the web. */
export default function Collections() {
  const c = useColors(), { user } = useSession(), uid = user?.uid;
  const load = useLoad(async () => uid ? { sounds: await favoriteSounds(uid), tags: await followedTags(uid) } : null, uid ?? 'guest');
  if (!uid) return <Notice title="Sign in to see your favourites." action="Step inside" onAction={() => router.push('/auth')} />;
  if (load.error && !load.data) return <Notice title="Your favourites couldn’t open." detail={load.error} action="Try again" onAction={load.reload} />;
  if (!load.data) return <Busy />;
  const { sounds, tags } = load.data;
  return <ScrollView contentContainerStyle={{ padding: 24, gap: 24, paddingBottom: 80 }} refreshControl={<RefreshControl tintColor={c.gold} refreshing={load.loading} onRefresh={() => { void load.reload(); }} />}>
    <Reveal><Label>YOUR COLLECTIONS</Label><Text style={[type.title, { marginTop: 10 }]}>Saved for later<Text style={{ color: c.gold }}>.</Text></Text></Reveal>
    <View style={{ gap: 12 }}>
      <Label>FAVOURITE SOUNDS</Label>
      {sounds.length === 0 && <Text style={type.small}>Tap the record on any post, then Add to favourites.</Text>}
      {sounds.map((sound, i) => <Animated.View key={sound.id} entering={FadeInDown.delay(i * 50).springify().damping(17).reduceMotion(ReduceMotion.System)}>
        <MotionPressable accessibilityLabel={`Open ${sound.title}`} onPress={() => router.push({ pathname: '/sound/[id]', params: { id: sound.id } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 18, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
          <Vinyl size={52} art={sound.albumArt} spinning={false} />
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{ color: c.text, fontFamily: f.title, fontSize: 15 }} numberOfLines={1}>{sound.title}</Text>
            <Text style={type.small} numberOfLines={1}>{sound.isSong ? sound.artist : `Original sound · ${sound.uploaderName}`} · {(sound.usageCount ?? 0).toLocaleString()} posts</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={c.muted} />
        </MotionPressable>
      </Animated.View>)}
    </View>
    <View style={{ gap: 12 }}>
      <Label>HASHTAGS YOU FOLLOW</Label>
      {tags.length === 0 && <Text style={type.small}>Tap a #tag in any caption and follow it to see more of it in For You.</Text>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{tags.map(tag => <MotionPressable key={tag} accessibilityLabel={`Open #${tag}`} onPress={() => router.push({ pathname: '/tag/[tag]', params: { tag } })} style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, backgroundColor: `${c.gold}1a`, borderWidth: 1, borderColor: `${c.gold}55` }}><Text style={{ color: c.goldLight, fontFamily: f.semibold, fontSize: 13 }}>#{tag}</Text></MotionPressable>)}</View>
    </View>
  </ScrollView>;
}
