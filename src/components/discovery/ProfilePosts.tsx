import { useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useLoad } from '@/hooks/useLoad';
import { postsByUser, repostsByUser } from '@/lib/discovery';
import { useColors, fonts as f } from '@/lib/theme';
import { useExperience } from '@/providers/Experience';
import { MotionPressable } from '../Motion';
import { PostGrid } from './PostGrid';

type Tab = 'posts' | 'reposts';

/** Posts and Reposts tabs under a profile, with a sliding underline. */
export function ProfilePosts({ uid, hidden, pinned = [] }: { uid: string; hidden?: Set<string>; pinned?: string[] }) {
  const c = useColors(), { haptic } = useExperience();
  const [tab, setTab] = useState<Tab>('posts'), [width, setWidth] = useState(0);
  const load = useLoad(async () => tab === 'posts' ? postsByUser(uid) : repostsByUser(uid), `${uid}:${tab}`);
  const underline = useAnimatedStyle(() => ({ transform: [{ translateX: withSpring(tab === 'posts' ? 0 : width / 2, { damping: 18, stiffness: 200 }) }] }));
  // Pinned posts come first on the Posts tab, as on the website.
  const pins = tab === 'posts' ? new Set(pinned) : new Set<string>();
  const posts = (load.data ?? []).filter(p => !hidden?.has(p.uid)).sort((a, b) => Number(pins.has(b.id)) - Number(pins.has(a.id)));
  return <View style={{ gap: 12 }}>
    <View onLayout={e => setWidth(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', borderBottomWidth: 1, borderColor: c.border }}>
      {(['posts', 'reposts'] as const).map(t => <MotionPressable key={t} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} onPress={() => { haptic(); setTab(t); }} style={{ flex: 1, alignItems: 'center', paddingVertical: 12, flexDirection: 'row', justifyContent: 'center', gap: 7 }}>
        <Ionicons name={t === 'posts' ? 'grid-outline' : 'repeat'} size={17} color={tab === t ? c.gold : c.muted} />
        <Text style={{ color: tab === t ? c.text : c.muted, fontFamily: f.title, fontSize: 13 }}>{t === 'posts' ? 'Posts' : 'Reposts'}</Text>
      </MotionPressable>)}
      <Animated.View style={[{ position: 'absolute', bottom: -1, left: 0, width: width / 2, height: 2, backgroundColor: c.gold, borderRadius: 2 }, underline]} />
    </View>
    {load.error ? <Text style={{ color: c.muted, fontFamily: f.body, fontSize: 13, textAlign: 'center' }}>{load.error}</Text>
      : load.loading && !load.data ? <View style={{ height: 120 }} />
      : <PostGrid key={tab} posts={posts} pinned={pins} empty={tab === 'posts' ? 'No posts yet.' : 'No reposts yet.'} />}
  </View>;
}
