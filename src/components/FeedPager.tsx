import { FEED_HIDDEN, hiddenFeedPosts } from '@/lib/feedActions';
import { useCallback, useEffect, useRef, useState } from 'react';
import { setFeedModes } from '@/lib/feedModes';
import { Alert, AppState, DeviceEventEmitter, FlatList, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useSession } from '@/providers/Session';
import type { useOwnBlocks } from '@/hooks/useOwnBlocks';
import { subscribeSaved } from '@/lib/data';
import { readableError } from '@/lib/policy';
import { FeedCard } from './FeedCard';
import { CommentsSheet } from './CommentsSheet';
import { getWorldsOpen, WORLDS_VISIBILITY } from '@/lib/worlds';
import { getTourOpen } from './Onboarding';
import { Button, Busy, Notice, type } from './ui';
import type { CreatorPost } from '@/shared/webTypes';
export type FeedPageState = { items: CreatorPost[]; loading: boolean; error: string; hasMore: boolean; refresh: () => Promise<void>; more: () => Promise<void> };
export function FeedPager({ page, muted, emptyTitle, emptyDetail, blocks, withWorlds = false, respectReach = true, filter, prepend, toTop = 0, startAt = 0, onActive, autoNext = false }: { page: FeedPageState; muted: boolean; emptyTitle?: string; emptyDetail?: string; blocks: ReturnType<typeof useOwnBlocks>; withWorlds?: boolean; respectReach?: boolean; filter?: (post: CreatorPost) => boolean; prepend?: CreatorPost[]; toTop?: number; startAt?: number; onActive?: (post: CreatorPost) => void; autoNext?: boolean }) {
  const { user } = useSession(), uid = user?.uid;
  const [seeking, setSeeking] = useState(false), [height, setHeight] = useState(500), [activeId, setActiveId] = useState(''), [focused, setFocused] = useState(false), [foreground, setForeground] = useState(AppState.currentState === 'active'), [tourOpen, setTourOpen] = useState(getTourOpen), [worldsOpen, setWorldsOpen] = useState(getWorldsOpen);
  const [savedState, setSavedState] = useState<{ uid: string; ids: Set<string> } | null>(null), [discussion, setDiscussion] = useState<{ uid: string | undefined; post: CreatorPost } | null>(null);
  const [hidden, setHidden] = useState<{ uid: string; ids: Set<string> } | null>(null);
  useEffect(() => { let alive = true; const reload = (changed?: string) => { if (changed && changed !== (uid ?? 'guest')) return; void hiddenFeedPosts(uid ?? 'guest').then(ids => { if (alive) { setHidden({ uid: uid ?? 'guest', ids }); setActiveId(''); } }); }; reload(); const event = DeviceEventEmitter.addListener(FEED_HIDDEN, reload); return () => { alive = false; event.remove(); }; }, [uid]);
  const comments = discussion?.uid === user?.uid && !blocks.ids.has(discussion?.post.uid ?? '') ? discussion?.post : null;
  useEffect(() => { if (uid) return subscribeSaved(uid, ids => setSavedState({ uid, ids }), error => Alert.alert('Couldn’t load saved posts', readableError(error))); }, [uid]);
  // Clear display belongs to the feed on screen: leaving it brings the normal display back.
  useFocusEffect(useCallback(() => { setFocused(true); return () => { setFocused(false); setFeedModes({ clear: false }); }; }, []));
  const list = useRef<FlatList<CreatorPost>>(null);
  // "N new posts": the parent hands newly published posts to show first, then asks to scroll up.
  useEffect(() => { if (toTop) list.current?.scrollToOffset({ offset: 0, animated: true }); }, [toTop]);
  // A series opens at the requested part once the list has its real height.
  const started = useRef(false);
  useEffect(() => { if (!started.current && startAt > 0 && page.items.length > startAt && height > 1) { started.current = true; list.current?.scrollToOffset({ offset: startAt * height, animated: false }); } }, [startAt, page.items.length, height]);
  const merged = prepend?.length ? [...prepend, ...page.items.filter(post => !prepend.some(top => top.id === post.id))] : page.items;
  useEffect(() => { const state = AppState.addEventListener('change', value => setForeground(value === 'active')); const tour = DeviceEventEmitter.addListener('ileotaku:mobile-tour-visibility', setTourOpen); const worlds = DeviceEventEmitter.addListener(WORLDS_VISIBILITY, setWorldsOpen); return () => { state.remove(); tour.remove(); worlds.remove(); }; }, []);
  // The page on screen. When the feed changes height (Clear display hides the tab bar), the list
  // keeps its old offset, so it is moved back to this page at the new height.
  const activeIndex = useRef(startAt), snapTo = useRef(-1);
  const seen = useCallback(({ viewableItems }: { viewableItems: { isViewable: boolean; item: CreatorPost; index?: number | null }[] }) => { const visible = viewableItems.find(item => item.isViewable); if (visible) { setActiveId(visible.item.id); if (visible.index != null) activeIndex.current = visible.index; } }, []);
  useEffect(() => { if (snapTo.current < 0) return; const index = snapTo.current; snapTo.current = -1; list.current?.scrollToOffset({ offset: index * height, animated: false }); }, [height]);
  const resized = (next: number) => { if (next === height) return; if (started.current || startAt === 0) snapTo.current = activeIndex.current; setHeight(next); };
  const visibleItems = merged.filter(post => !blocks.ids.has(post.uid) && (!filter || filter(post)) && (!respectReach || !(hidden?.uid === (uid ?? 'guest') && hidden.ids.has(post.id))));
  const activePost = activeId ? visibleItems.find(post => post.id === activeId) : startAt ? undefined : visibleItems[0];
  useEffect(() => { if (activePost && focused) onActive?.(activePost); }, [activePost, focused, onActive]);
  if (blocks.error) return <Notice title="Your feed preferences couldn’t load." detail={blocks.error} action="Try again" onAction={blocks.retry} />;
  return <View style={{ flex: 1 }} onLayout={event => resized(Math.max(1, Math.round(event.nativeEvent.layout.height)))}><FlatList ref={list} scrollEnabled={!seeking} data={visibleItems} keyExtractor={post => `${user?.uid ?? 'guest'}:${post.id}`} pagingEnabled snapToInterval={height} decelerationRate="fast" showsVerticalScrollIndicator={false} windowSize={3} maxToRenderPerBatch={2} initialNumToRender={1} onViewableItemsChanged={seen} viewabilityConfig={{ itemVisiblePercentThreshold: 70 }} extraData={{ activeId, focused, foreground, tourOpen, worldsOpen, muted, savedState, comments }} onEndReached={() => { if (!page.loading && !page.error) void page.more(); }} onEndReachedThreshold={1} onRefresh={page.refresh} refreshing={page.loading && !!page.items.length} getItemLayout={(_, index) => ({ length: height, offset: height * index, index })} renderItem={({ item, index }) => <View style={{ height }}><FeedCard autoNext={autoNext} onEnded={() => { try { list.current?.scrollToIndex({ index: index + 1, animated: true }); } catch { /* last post: nothing to scroll to */ } }} respectReach={respectReach} onSeeking={setSeeking} withWorlds={withWorlds} post={item} active={focused && foreground && !tourOpen && !worldsOpen && !comments && (activeId ? item.id === activeId : index === startAt)} muted={muted} saved={savedState?.uid === user?.uid && !!savedState?.ids.has(item.id)} openComments={() => setDiscussion({ uid: user?.uid, post: item })} /></View>} ListEmptyComponent={page.loading ? <Busy /> : <Notice title={emptyTitle || 'Something good is on its way.'} detail={page.error || emptyDetail || 'Your feed is waiting for its next great discovery.'} action={page.error ? 'Try again' : page.hasMore ? 'Keep looking' : 'Refresh feed'} onAction={() => { void (page.hasMore ? page.more() : page.refresh()); }} />} ListFooterComponent={page.items.length && (page.error || page.hasMore) ? <View style={{ padding: 24, gap: 12 }}>{page.error ? <Text style={type.body}>{page.error}</Text> : null}<Button secondary title={page.error ? 'Try again' : 'More discoveries'} loading={page.loading} onPress={() => { void page.more(); }} /></View> : undefined} />{comments && <CommentsSheet key={`${user?.uid ?? 'guest'}:${comments.id}`} post={comments} close={() => setDiscussion(null)} />}</View>;
}
