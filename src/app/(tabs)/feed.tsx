import { useFeedSound } from '@/hooks/useFeedSound';
import { useSocial } from '@/providers/Social';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DeviceEventEmitter, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { CLIP_PUBLISHED } from '@/lib/studioEvents';
import { useSession } from '@/providers/Session';
import { feedPage, subscribeLatestPosts, type FeedCursor, type FeedMode } from '@/lib/data';
import { FeedTune, FEED_FILTERS, passesFeedFilter, type FeedFilter } from '@/components/FeedTune';
import type { CreatorPost } from '@/shared/webTypes';
import { useOwnBlocks } from '@/hooks/useOwnBlocks';
import { usePaged } from '@/hooks/usePaged';
import { FeedPager } from '@/components/FeedPager';
import { ContinueWatchingChip } from '@/components/ContinueWatching';
import { StatusBar } from 'expo-status-bar';
import { useFeedModes } from '@/lib/feedModes';
import { MotionPressable } from '@/components/Motion';
import { useColors, fonts as f } from '@/lib/theme';
export default function Feed() {
  const c = useColors();

  const { user, profile } = useSession(), blocks = useOwnBlocks(user?.uid), insets = useSafeAreaInsets();
  const social = useSocial();
  const { muted, toggle } = useFeedSound();
  const { width, fontScale } = useWindowDimensions(), compact = width < 400 || fontScale > 1.15;
  const { clear } = useFeedModes();
  const [mode, setMode] = useState<FeedMode>('forYou');
  const [published, setPublished] = useState(0);
  useEffect(() => { const event = DeviceEventEmitter.addListener(CLIP_PUBLISHED, (uid: string) => { if (uid === user?.uid) { setPublished(value => value + 1); setMode('forYou'); } }); return () => event.remove(); }, [user?.uid]);
  const [filter, setFilter] = useState<FeedFilter>('all'), [tuning, setTuning] = useState(false), [resets, setResets] = useState(0);
  const [pending, setPending] = useState<CreatorPost[]>([]), [shownFirst, setShownFirst] = useState<CreatorPost[]>([]), [toTop, setToTop] = useState(0);
  const page = usePaged<CreatorPost, FeedCursor>(cursor => feedPage(profile, cursor, mode), `${user?.uid ?? 'guest'}:${profile?.isAdult}:${published}:${profile?.following?.join(',') ?? ''}:${mode}:${[...blocks.ids].sort().join(',')}:${resets}`);
  const feedKey = `${mode}:${user?.uid ?? 'guest'}:${published}:${resets}`;
  // Newly published posts from you and people you follow wait behind a "new posts" button, as on the website.
  const loadedAt = useRef({ key: '', at: 0 }), known = useRef(new Set<string>());
  useEffect(() => { known.current = new Set([...page.items, ...shownFirst].map(post => post.id)); }, [page.items, shownFirst]);
  const followingKey = profile?.following?.join(',') ?? '';
  useEffect(() => {
    if (!user) return;
    loadedAt.current = { key: feedKey, at: Date.now() };
    const following = new Set(followingKey ? followingKey.split(',') : []);
    return subscribeLatestPosts(latest => {
      const fresh = latest.filter(post => {
        if (known.current.has(post.id) || blocks.ids.has(post.uid) || (Date.parse(post.createdAt) || 0) <= loadedAt.current.at) return false;
        const mine = post.uid === user.uid, follows = following.has(post.uid);
        if (mode === 'following') return follows;
        if (mode === 'ai') return post.aiGenerated === true && (mine || follows);
        return post.forYouEligible !== false && (mine || follows);
      });
      if (fresh.length) setPending(previous => [...fresh.filter(post => !previous.some(p => p.id === post.id)), ...previous].slice(0, 20));
    }, () => {});
  }, [user, feedKey, followingKey, blocks.ids, mode]);
  const filterFn = useMemo(() => (filter === 'all' ? undefined : (post: CreatorPost) => passesFeedFilter(post, filter)), [filter]);
  function switchMode(next: FeedMode) { setMode(next); setPending([]); setShownFirst([]); }
  return <SafeAreaView edges={['left', 'right']} style={{ flex: 1, backgroundColor: c.bg }}>
    <FeedPager withWorlds blocks={blocks} key={feedKey} page={page} muted={muted} filter={filterFn} prepend={shownFirst} toTop={toTop} emptyTitle={filter !== 'all' && page.items.length ? 'No matching posts.' : mode === 'following' ? 'Make this feed yours.' : mode === 'ai' ? 'No AI Shorts yet.' : undefined} emptyDetail={filter !== 'all' && page.items.length ? 'Your filter hides everything loaded so far. Change it from the tune button.' : mode === 'following' ? 'Follow people you discover in For you. Their public posts will appear here.' : mode === 'ai' ? 'Videos marked “Made with AI” appear here. Anyone can post one.' : undefined} />
    <StatusBar hidden={clear} />
    {!clear && <><LinearGradient pointerEvents="none" colors={['#080705dd', '#08070577', 'transparent']} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top + 110 }} />
    <View style={{ position: 'absolute', top: insets.top, left: 0, right: 0, flexDirection: 'row', paddingLeft: 16, paddingRight: 6, paddingVertical: 6, alignItems: 'center', gap: 4 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" style={{ flex: 1 }} contentContainerStyle={{ gap: compact ? 12 : 16, paddingRight: 8, alignItems: 'center' }}>
        {[{ value: 'forYou' as const, title: 'For you' }, { value: 'following' as const, title: 'Following' }, { value: 'ai' as const, title: 'AI Shorts' }].map(tab => <MotionPressable key={tab.value} accessibilityRole="tab" accessibilityState={{ selected: mode === tab.value }} onPress={() => { if (tab.value === 'following' && !user) router.push('/auth'); else switchMode(tab.value); }} style={{ minHeight: 44, justifyContent: 'center' }}><Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ fontFamily: f.title, fontSize: compact ? 14 : 16, color: mode === tab.value ? '#fff' : '#ffffffa6', textShadowColor: '#000c', textShadowRadius: 6 }}>{tab.title}</Text><View style={{ height: 2.5, borderRadius: 2, marginTop: 4, alignSelf: 'center', width: mode === tab.value ? 22 : 0, backgroundColor: c.gold }} /></MotionPressable>)}
      </ScrollView>
      <View style={{ flexDirection: 'row', flexShrink: 0 }}>
        <MotionPressable accessibilityLabel="Create a moment" onPress={() => router.push('/compose')} style={actionStyle}><Ionicons style={iconGlow} name="add-circle-outline" color={c.gold} size={25} /></MotionPressable>
        <MotionPressable accessibilityLabel={filter === 'all' ? 'Tune your feed' : `Tune your feed, showing ${FEED_FILTERS.find(item => item.value === filter)?.label}`} onPress={() => setTuning(true)} style={actionStyle}><Ionicons style={iconGlow} name="options-outline" color={filter === 'all' ? c.text : c.goldLight} size={22} /></MotionPressable>
        <MotionPressable accessibilityLabel="Search feed" onPress={() => router.push('/feed-search')} style={actionStyle}><Ionicons style={iconGlow} name="search-outline" color={c.text} size={22} /></MotionPressable><MotionPressable accessibilityLabel={`Messages, ${social.unread} unread`} onPress={() => router.push('/messages')} style={actionStyle}><Ionicons style={iconGlow} name="chatbubbles-outline" color={c.gold} size={22} />{social.unread > 0 && <View style={{ width: 7, height: 7, backgroundColor: c.goldLight, borderRadius: 4, position: 'absolute', top: 7, right: 7 }} />}</MotionPressable>
        <MotionPressable accessibilityLabel={muted ? 'Turn sound on' : 'Mute sound'} onPress={toggle} style={actionStyle}><Ionicons style={iconGlow} name={muted ? 'volume-mute-outline' : 'volume-high-outline'} size={22} color={c.text} /></MotionPressable>
      </View>
    </View>
    {mode === 'ai' && !pending.length && <View style={{ position: 'absolute', top: insets.top + 60, left: 0, right: 0 }}><ContinueWatchingChip uid={user?.uid} /></View>}
    {pending.length > 0 && <MotionPressable accessibilityLabel={pending.length === 1 ? 'Show 1 new post' : `Show ${pending.length} new posts`} onPress={() => { setShownFirst(previous => [...pending, ...previous.filter(post => !pending.some(p => p.id === post.id))]); setPending([]); setToTop(n => n + 1); }} style={{ position: 'absolute', top: insets.top + 60, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: c.gold }}><Ionicons name="arrow-up" size={14} color={c.bg} /><Text style={{ fontFamily: f.semibold, fontSize: 12, color: c.bg }}>{pending.length === 1 ? '1 new post' : `${pending.length} new posts`}</Text></MotionPressable>}</>}
    {tuning && <FeedTune uid={user?.uid} filter={filter} setFilter={setFilter} close={() => setTuning(false)} onReset={() => { setResets(n => n + 1); }} />}
  </SafeAreaView>;
}
const iconGlow = { textShadowColor: '#000c', textShadowRadius: 6 };
const actionStyle = { width: 36, height: 44, alignItems: 'center' as const, justifyContent: 'center' as const };
