import { useEffect, useState } from 'react';
import { Alert, RefreshControl, ScrollView, Share, Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, FadeInDown, ReduceMotion, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSession } from '@/providers/Session';
import { useExperience } from '@/providers/Experience';
import { useLoad } from '@/hooks/useLoad';
import { useOwnBlocks } from '@/hooks/useOwnBlocks';
import { isFollowingTag, normalTag, postsWithTag, setTagFollow, tagStats } from '@/lib/discovery';
import { readableError } from '@/lib/policy';
import { useColors, fonts as f } from '@/lib/theme';
import { Busy, Button, Notice, type } from '@/components/ui';
import { PostGrid } from '@/components/discovery/PostGrid';

/** A hashtag's page: hottest posts first, and a follow that boosts the tag in your For You. */
export default function TagPage() {
  const params = useLocalSearchParams<{ tag: string }>(), tag = normalTag(params.tag ?? '');
  const c = useColors(), { user } = useSession(), { haptic, reducedMotion } = useExperience(), blocks = useOwnBlocks(user?.uid);
  const load = useLoad(async () => { const [posts, stats] = await Promise.all([postsWithTag(tag), tagStats(tag)]); return { posts, stats }; }, tag);
  const [following, setFollowing] = useState<boolean | null>(null), [busy, setBusy] = useState(false), [delta, setDelta] = useState(0), [refreshing, setRefreshing] = useState(false);
  const uid = user?.uid;
  useEffect(() => {
    if (!uid || !tag) return;
    let live = true;
    isFollowingTag(uid, tag).then(on => { if (live) setFollowing(on); }).catch(() => {});
    return () => { live = false; };
  }, [tag, uid]);
  // The hash turns slowly in 3D, like a sign hanging over the page.
  const turn = useSharedValue(0);
  useEffect(() => {
    if (reducedMotion) return;
    turn.set(withRepeat(withTiming(1, { duration: 7000, easing: Easing.inOut(Easing.sin) }), -1, true));
    return () => cancelAnimation(turn);
  }, [reducedMotion, turn]);
  const glyph = useAnimatedStyle(() => ({ transform: [{ perspective: 500 }, { rotateY: `${-35 + turn.get() * 70}deg` }, { rotateX: '12deg' }] }));
  if (!tag) return <Notice title="That tag isn’t valid." />;
  if (load.error && !load.data) return <Notice title={`#${tag} couldn’t open.`} detail={load.error} action="Try again" onAction={load.reload} />;
  if (!load.data) return <Busy />;
  const posts = load.data.posts.filter(p => !blocks.ids.has(p.uid)), followers = Math.max(0, load.data.stats.followCount + delta);
  async function follow() {
    if (!uid) { router.push('/auth'); return; }
    const next = !following;
    setBusy(true); setFollowing(next); setDelta(d => d + (next ? 1 : -1)); haptic(next ? 'success' : undefined);
    try { await setTagFollow(uid, tag, next); }
    catch (e) { setFollowing(!next); setDelta(d => d - (next ? 1 : -1)); Alert.alert('Couldn’t update this tag', readableError(e)); }
    finally { setBusy(false); }
  }
  return <ScrollView contentContainerStyle={{ paddingBottom: 80 }} refreshControl={<RefreshControl tintColor={c.gold} refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load.reload().finally(() => setRefreshing(false)); }} />}>
    <LinearGradient colors={['#c4622d33', c.bg]} style={{ padding: 24, paddingTop: 30, gap: 18 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
        <Animated.View style={[{ width: 84, height: 84, borderRadius: 24, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center', shadowColor: c.gold, shadowOpacity: 0.35, shadowRadius: 18, elevation: 8 }, glyph]}><Text style={{ color: c.gold, fontFamily: f.title, fontSize: 48, lineHeight: 56 }}>#</Text></Animated.View>
        <Animated.View entering={FadeInDown.springify().damping(15).reduceMotion(ReduceMotion.System)} style={{ flex: 1, gap: 4 }}>
          <Text style={[type.title, { fontSize: 28 }]} numberOfLines={2}>#{tag}</Text>
          <Text style={type.small}>{Math.max(load.data.stats.postCount, posts.length).toLocaleString()} posts · {followers.toLocaleString()} following</Text>
        </Animated.View>
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button style={{ flex: 1 }} secondary={!!following} title={following ? 'Following ✓' : 'Follow tag'} disabled={busy || following === null && !!uid} onPress={() => { void follow(); }} />
        <Button secondary title="Share" onPress={() => { void Share.share({ message: `#${tag} on IleOtaku: https://ileotaku.com/feed/tag/${tag}` }); }} />
      </View>
      {following && <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Ionicons name="sparkles" size={13} color={c.goldLight} /><Text style={type.small}>Posts with #{tag} show up more in your For You.</Text></View>}
    </LinearGradient>
    <View style={{ paddingHorizontal: 3 }}><PostGrid posts={posts} empty={`No posts with #${tag} yet. Be the first.`} /></View>
  </ScrollView>;
}
