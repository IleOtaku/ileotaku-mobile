import { useEffect, useState } from 'react';
import { DeviceEventEmitter, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { CLIP_PUBLISHED } from '@/lib/studioEvents';
import { useSession } from '@/providers/Session';
import { feedPage } from '@/lib/data';
import { useOwnBlocks } from '@/hooks/useOwnBlocks';
import { usePaged } from '@/hooks/usePaged';
import { FeedPager } from '@/components/FeedPager';
import { MotionPressable } from '@/components/Motion';
import { colors as c, fonts as f } from '@/lib/theme';
export default function Feed() {
  const { user, profile } = useSession(), blocks = useOwnBlocks(user?.uid);
  const [muted, setMuted] = useState(true), [mode, setMode] = useState<'forYou' | 'following'>('forYou');
  const [published, setPublished] = useState(0);
  useEffect(() => { const event = DeviceEventEmitter.addListener(CLIP_PUBLISHED, (uid: string) => { if (uid === user?.uid) { setPublished(value => value + 1); setMode('forYou'); } }); return () => event.remove(); }, [user?.uid]);
  const page = usePaged(cursor => feedPage(profile, cursor, mode), `${user?.uid ?? 'guest'}:${profile?.isAdult}:${published}:${profile?.following?.join(',') ?? ''}:${mode}:${[...blocks.ids].sort().join(',')}`);
  return <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: c.bg }}>
    <View style={{ flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 8, alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        {[{ value: 'forYou' as const, title: 'For you' }, { value: 'following' as const, title: 'Following' }].map(tab => <MotionPressable key={tab.value} accessibilityState={{ selected: mode === tab.value }} onPress={() => { if (tab.value === 'following' && !user) router.push('/auth'); else setMode(tab.value); }} style={{ minHeight: 44, justifyContent: 'center', borderBottomWidth: 2, borderColor: mode === tab.value ? c.gold : 'transparent' }}><Text style={{ fontFamily: f.title, fontSize: 16, color: mode === tab.value ? c.text : c.dim }}>{tab.title}</Text></MotionPressable>)}
      </View>
      <View style={{ flexDirection: 'row' }}>
        <MotionPressable accessibilityLabel="Create a clip" onPress={() => router.push('/studio')} style={actionStyle}><Ionicons name="add-circle-outline" color={c.gold} size={25} /></MotionPressable>
        <MotionPressable accessibilityLabel="Open saved feed moments" onPress={() => router.push('/saved')} style={actionStyle}><Ionicons name="bookmark-outline" color={c.gold} size={21} /></MotionPressable>
        <MotionPressable accessibilityLabel={muted ? 'Turn sound on' : 'Mute sound'} onPress={() => setMuted(!muted)} style={actionStyle}><Ionicons name={muted ? 'volume-mute-outline' : 'volume-high-outline'} size={22} color={c.text} /></MotionPressable>
      </View>
    </View>
    <FeedPager blocks={blocks} key={`${mode}:${user?.uid ?? 'guest'}:${published}`} page={page} muted={muted} emptyTitle={mode === 'following' ? 'Make this feed yours.' : undefined} emptyDetail={mode === 'following' ? 'Follow people you discover in For you. Their public posts will appear here.' : undefined} />
  </SafeAreaView>;
}
const actionStyle = { width: 44, height: 44, alignItems: 'center' as const, justifyContent: 'center' as const };
