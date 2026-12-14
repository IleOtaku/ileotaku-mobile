import { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useSession } from '@/providers/Session';
import { useLoad } from '@/hooks/useLoad';
import { useOwnBlocks } from '@/hooks/useOwnBlocks';
import { normalizePost } from '@/lib/social';
import { markPartWatched, partLabel, seriesDetail, seriesPosts } from '@/lib/shortSeries';
import { FeedPager } from '@/components/FeedPager';
import { type } from '@/components/ui';
import type { CreatorPost } from '@/shared/webTypes';

const WATCHED_AFTER_MS = 3000;

/** Binge an AI Shorts series in order (web /feed/series/[id]): opens at ?part=N, records progress and plays on. */
export default function SeriesPlayer() {
  const { id, part } = useLocalSearchParams<{ id: string; part?: string }>(), { user } = useSession(), blocks = useOwnBlocks(user?.uid);
  const load = useLoad(async () => {
    const detail = await seriesDetail(id), posts = seriesPosts(detail).map(post => ({ ...normalizePost(post, post.id), seriesId: id, seriesTitle: detail.series.title, seriesPart: post.seriesPart }));
    return { detail, posts };
  }, `${id}:${user?.uid}`);
  const posts = load.data?.posts ?? [], detail = load.data?.detail;
  const requested = Number(part), wanted = Number.isInteger(requested) && requested > 0 ? requested : detail?.viewer.resumePart ?? 1;
  const start = Math.max(0, posts.findIndex(post => post.seriesPart === wanted));
  const [current, setCurrent] = useState<number | null>(null), recorded = useRef(new Set<number>());
  const onActive = useCallback((post: CreatorPost) => { if (post.seriesPart) setCurrent(post.seriesPart); }, []);
  // Like the website, a part counts as watched after a few seconds on screen, not while swiping past.
  useEffect(() => {
    if (!current || recorded.current.has(current)) return;
    const timer = setTimeout(() => { recorded.current.add(current); void markPartWatched(id, current); }, WATCHED_AFTER_MS);
    return () => clearTimeout(timer);
  }, [current, id]);
  return <View style={{ flex: 1 }}>
    <Stack.Screen options={{ title: detail?.series.title ?? 'Series' }} />
    {!!detail && !!current && <Text accessibilityLiveRegion="polite" style={[type.small, { textAlign: 'center', paddingVertical: 6 }]}>{partLabel(current, posts.length)}{detail.series.complete ? ' · Complete' : ''}</Text>}
    <FeedPager respectReach={false} blocks={blocks} muted={false} startAt={start} onActive={onActive} autoNext page={{ items: posts, loading: load.loading, error: load.error, hasMore: false, refresh: load.reload, more: async () => {} }} emptyTitle="This series has no parts you can watch yet." emptyDetail="Parts may have been removed, or are limited to certain viewers." />
  </View>;
}
