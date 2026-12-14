import { Text, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, FadeIn, ReduceMotion, withDelay, withSpring, withTiming, type EntryAnimationsValues } from 'react-native-reanimated';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { postThumbnail } from '@/lib/discovery';
import { paidPart } from '@/lib/paidParts';
import { useColors, fonts as f } from '@/lib/theme';
import { useExperience } from '@/providers/Experience';
import type { CreatorPost } from '@/shared/webTypes';
import { MotionPressable } from '../Motion';

const compact = (n: number) => n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(1)}K` : `${n}`;

/** Tiles turn over into place like cards dealt face-up, row by row. */
function dealt(index: number) {
  return (_: EntryAnimationsValues) => {
    'worklet';
    const delay = Math.min(index, 18) * 45;
    return {
      initialValues: { opacity: 0, transform: [{ perspective: 700 }, { rotateX: '-75deg' }, { translateY: 26 }, { scale: 0.92 }] },
      animations: {
        opacity: withDelay(delay, withTiming(1, { duration: 260 })),
        transform: [{ perspective: 700 }, { rotateX: withDelay(delay, withSpring('0deg', { damping: 14, stiffness: 140 })) }, { translateY: withDelay(delay, withSpring(0, { damping: 16 })) }, { scale: withDelay(delay, withTiming(1, { duration: 380, easing: Easing.out(Easing.back(1.6)) })) }],
      },
    };
  };
}

/** Three-across post tiles for profiles, sound pages and hashtag pages. */
export function PostGrid({ posts, gap = 3, inset = 0, empty, pinned }: { posts: CreatorPost[]; gap?: number; inset?: number; empty?: string; pinned?: Set<string> }) {
  const c = useColors(), { width } = useWindowDimensions(), { reducedMotion } = useExperience();
  const size = Math.floor((width - inset * 2 - gap * 2) / 3);
  if (!posts.length) return empty ? <Text style={{ color: c.muted, fontFamily: f.body, fontSize: 13, textAlign: 'center', paddingVertical: 30 }}>{empty}</Text> : null;
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
    {posts.map((post, i) => {
      const thumb = postThumbnail(post), views = post.viewCount ?? post.views ?? 0;
      return <Animated.View key={post.id} entering={reducedMotion ? FadeIn.reduceMotion(ReduceMotion.System) : dealt(i)}>
        <MotionPressable accessibilityLabel={`Open ${post.displayName}'s post${post.content ? `: ${post.content.slice(0, 60)}` : ''}`} onPress={() => router.push({ pathname: '/moment/[id]', params: { id: post.id } })} style={{ width: size, height: Math.round(size * 1.42), borderRadius: 10, overflow: 'hidden', backgroundColor: c.raised }}>
          {thumb ? <Image source={thumb} contentFit="cover" style={{ width: '100%', height: '100%' }} transition={reducedMotion ? 0 : 220} recyclingKey={post.id} />
            : <View style={{ flex: 1, padding: 10, justifyContent: 'center' }}><Text style={{ color: c.text, fontFamily: f.body, fontSize: 11, lineHeight: 16 }} numberOfLines={6}>{post.content}</Text></View>}
          {paidPart(post) ? <Ionicons name="lock-closed" accessibilityLabel="Paid part" size={13} color="#fff" style={{ position: 'absolute', top: 7, right: 7, textShadowColor: '#000', textShadowRadius: 6 }} /> : !!post.videoUrl && <Ionicons name="play" size={14} color="#fff" style={{ position: 'absolute', top: 7, right: 7, textShadowColor: '#000', textShadowRadius: 6 }} />}
          {pinned?.has(post.id) && <View accessibilityLabel="Pinned" style={{ position: 'absolute', top: 6, left: 6, flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8, backgroundColor: c.gold }}><Ionicons name="pin" size={10} color="#000" /><Text style={{ color: '#000', fontFamily: f.semibold, fontSize: 9 }}>Pinned</Text></View>}
          <View style={{ position: 'absolute', left: 7, bottom: 6, flexDirection: 'row', alignItems: 'center', gap: 3 }}><Ionicons name="play-outline" size={11} color="#fff" /><Text style={{ color: '#fff', fontFamily: f.semibold, fontSize: 10, textShadowColor: '#000', textShadowRadius: 6 }}>{compact(views)}</Text></View>
        </MotionPressable>
      </Animated.View>;
    })}
  </View>;
}
