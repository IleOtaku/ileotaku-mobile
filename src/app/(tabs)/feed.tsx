import { useFeedSound } from '@/hooks/useFeedSound';
import { useSocial } from '@/providers/Social';
import { useEffect, useState } from 'react';
import { DeviceEventEmitter, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { CLIP_PUBLISHED } from '@/lib/studioEvents';
import { useSession } from '@/providers/Session';
import { feedPage, type FeedCursor, type FeedMode } from '@/lib/data';
import type { CreatorPost } from '@/shared/webTypes';
import { useOwnBlocks } from '@/hooks/useOwnBlocks';
import { usePaged } from '@/hooks/usePaged';
import { FeedPager } from '@/components/FeedPager';
import { StatusBar } from 'expo-status-bar';
import { useFeedModes } from '@/lib/feedModes';
import { MotionPressable } from '@/components/Motion';
import { useColors, fonts as f } from '@/lib/theme';
export default function Feed() {
  const c = useColors();

  const { user, profile } = useSession(), blocks = useOwnBlocks(user?.uid), insets = useSafeAreaInsets();
  const social = useSocial();
  const { muted, toggle } = useFeedSound();
  const { clear } = useFeedModes();
  const [mode, setMode] = useState<FeedMode>('forYou');
  const [published, setPublished] = useState(0);
  useEffect(() => { const event = DeviceEventEmitter.addListener(CLIP_PUBLISHED, (uid: string) => { if (uid === user?.uid) { setPublished(value => value + 1); setMode('forYou'); } }); return () => event.remove(); }, [user?.uid]);
  const page = usePaged<CreatorPost, FeedCursor>(cursor => feedPage(profile, cursor, mode), `${user?.uid ?? 'guest'}:${profile?.isAdult}:${published}:${profile?.following?.join(',') ?? ''}:${mode}:${[...blocks.ids].sort().join(',')}`);
  return <SafeAreaView edges={['left', 'right']} style={{ flex: 1, backgroundColor: c.bg }}>
    <FeedPager withWorlds blocks={blocks} key={`${mode}:${user?.uid ?? 'guest'}:${published}`} page={page} muted={muted} emptyTitle={mode === 'following' ? 'Make this feed yours.' : mode === 'ai' ? 'No AI Shorts yet.' : undefined} emptyDetail={mode === 'following' ? 'Follow people you discover in For you. Their public posts will appear here.' : mode === 'ai' ? 'Videos marked “Made with AI” appear here. Anyone can post one.' : undefined} />
    <StatusBar hidden={clear} />
    {!clear && <><LinearGradient pointerEvents="none" colors={['#080705dd', '#08070577', 'transparent']} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top + 110 }} />
    <View style={{ position: 'absolute', top: insets.top, left: 0, right: 0, flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 8, alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 10, flexShrink: 1 }}>
        {[{ value: 'forYou' as const, title: 'For you' }, { value: 'following' as const, title: 'Following' }, { value: 'ai' as const, title: 'AI Shorts' }].map(tab => <MotionPressable key={tab.value} accessibilityRole="tab" accessibilityState={{ selected: mode === tab.value }} onPress={() => { if (tab.value === 'following' && !user) router.push('/auth'); else setMode(tab.value); }} style={{ minHeight: 44, justifyContent: 'center', borderBottomWidth: 2, borderColor: mode === tab.value ? c.gold : 'transparent' }}><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontFamily: f.title, fontSize: 15, color: mode === tab.value ? c.text : c.dim }}>{tab.title}</Text></MotionPressable>)}
      </View>
      <View style={{ flexDirection: 'row' }}>
        <MotionPressable accessibilityLabel="Create a moment" onPress={() => router.push('/compose')} style={actionStyle}><Ionicons name="add-circle-outline" color={c.gold} size={25} /></MotionPressable>
        <MotionPressable accessibilityLabel="Search feed" onPress={() => router.push('/feed-search')} style={actionStyle}><Ionicons name="search-outline" color={c.text} size={22} /></MotionPressable><MotionPressable accessibilityLabel={`Messages, ${social.unread} unread`} onPress={() => router.push('/messages')} style={actionStyle}><Ionicons name="chatbubbles-outline" color={c.gold} size={22} />{social.unread > 0 && <View style={{ width: 7, height: 7, backgroundColor: c.goldLight, borderRadius: 4, position: 'absolute', top: 7, right: 7 }} />}</MotionPressable>
        <MotionPressable accessibilityLabel={muted ? 'Turn sound on' : 'Mute sound'} onPress={toggle} style={actionStyle}><Ionicons name={muted ? 'volume-mute-outline' : 'volume-high-outline'} size={22} color={c.text} /></MotionPressable>
      </View>
    </View></>}
  </SafeAreaView>;
}
const actionStyle = { width: 39, height: 44, alignItems: 'center' as const, justifyContent: 'center' as const };
