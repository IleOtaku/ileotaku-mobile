import { SeasonGreeting, Snowfall } from '@/components/season/Season';
import { FilterBar } from '@/components/FilterBar';
import { FilterChip } from '@/components/FilterChip';
import { StoriesBar } from '@/components/stories/StoriesBar';
import { useSocial } from '@/providers/Social';
import { useEffect, useMemo, useState } from 'react';
import { DeviceEventEmitter, FlatList, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useIsFocused } from 'expo-router';
import { AmbientOrbits } from '@/components/AmbientOrbits';
import { getWorldsOpen, WORLDS_VISIBILITY } from '@/lib/worlds';
import { getTourOpen } from '@/components/Onboarding';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSession } from '@/providers/Session';
import { fullCatalog } from '@/lib/data';
import { searchCatalog, type CatalogFilter } from '@/lib/catalogSearch';
import { BrandMark } from '@/components/BrandMark';
import { useLoad } from '@/hooks/useLoad';
import type { PublishedSeries } from '@/shared/webTypes';
import { useColors, fonts as f } from '@/lib/theme';
import { Busy, Button, IconButton, Label, Notice, type, WorkCard } from '@/components/ui';
import type { ComponentProps } from 'react';
import { MotionPressable, Reveal } from '@/components/Motion';
import { Spotlight } from '@/components/discovery/Spotlight';
import { ContinueReading } from '@/components/discovery/ContinueReading';
const filters = ['All worlds', 'Stories', 'Comics', 'Originals'] as const;
const emptyCatalog: PublishedSeries[] = [];
export default function Explore() {
  const c = useColors();

  const { user, profile } = useSession(), { width } = useWindowDimensions(), focused = useIsFocused();
  const [worldsOpen, setWorldsOpen] = useState(getWorldsOpen), [tourOpen, setTourOpen] = useState(getTourOpen);
  useEffect(() => {
    const worlds = DeviceEventEmitter.addListener(WORLDS_VISIBILITY, setWorldsOpen), tour = DeviceEventEmitter.addListener('ileotaku:mobile-tour-visibility', setTourOpen);
    return () => { worlds.remove(); tour.remove(); };
  }, []);
  const [search, setSearch] = useState(''), [filter, setFilter] = useState<CatalogFilter>('All worlds'), [genre, setGenre] = useState('All'), [sort, setSort] = useState<'new' | 'popular'>('new');
  const scope = `${user?.uid ?? 'guest'}:${profile?.isAdult}`;
  const page = useLoad(signal => fullCatalog(profile?.isAdult, signal), scope);
  const works = page.data ?? emptyCatalog;
  const items = useMemo(() => searchCatalog(works, { search, filter, genre, sort }), [works, filter, search, genre, sort]);
  const resultScope = JSON.stringify([scope, search, filter, genre, sort]);
  const [pagination, setPagination] = useState({ scope: resultScope, count: 40 });
  const visibleCount = pagination.scope === resultScope ? pagination.count : 40;
  const hasMore = visibleCount < items.length;
  const showMore = () => setPagination(previous => ({ scope: resultScope, count: (previous.scope === resultScope ? previous.count : 40) + 40 }));
  const clearFilters = () => { setSearch(''); setFilter('All worlds'); setGenre('All'); };
  const featured = [...works.filter(w => w.isFeatured), ...works.filter(w => !w.isFeatured)].slice(0, 5);
  const genres = [...new Set(works.flatMap(w => w.genres ?? []))].sort();
  const columns = width >= 700 ? 4 : 2, cardWidth = (width - 48 - (columns - 1) * 16) / columns;
  const firstName = profile?.displayName?.split(' ')[0];
  const social = useSocial();
  return <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: c.bg }}><AmbientOrbits active={focused && !worldsOpen && !tourOpen} /><FlatList key={columns} data={items.slice(0, visibleCount)} numColumns={columns} keyExtractor={w => w.id} columnWrapperStyle={{ gap: 16 }} contentContainerStyle={{ padding: 24, gap: 24, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" refreshing={page.loading && !!works.length} onRefresh={() => { void page.reload(); }}
    ListHeaderComponent={<View style={{ gap: 24 }}>

      <Reveal delay={50}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><BrandMark size={32} /><View style={{ flex: 1 }}><Label>{firstName ? `WELCOME HOME, ${firstName.toLocaleUpperCase()}.` : 'YOUR IMAGINATION, AT HOME.'}</Label></View><HeaderIcon icon="notifications-outline" label="Activity" count={social.alerts} onPress={() => router.push(user ? '/notifications' : '/auth')} /><HeaderIcon icon="chatbubbles-outline" label="Messages" count={social.unread} onPress={() => router.push(user ? '/messages' : '/auth')} /></View><Text style={[type.title, { marginTop: 12, fontSize: 30, lineHeight: 35 }]}>Find your next{ '\n' }obsession<Text style={{ color: c.gold }}>.</Text></Text></Reveal>
      <View style={{ backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: 16, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', gap: 10 }}><Ionicons name="search-outline" size={19} color={c.muted} /><TextInput accessibilityLabel="Search the full catalogue" placeholder="Search every title, creator, genre…" placeholderTextColor={c.dim} value={search} onChangeText={setSearch} returnKeyType="search" style={{ flex: 1, paddingVertical: 15, color: c.text, fontFamily: f.body }} />{search ? <IconButton name="close" label="Clear search" onPress={() => setSearch('')} /> : null}</View>
      {!search && <><StoriesBar /><FilterBar>{[{ icon: 'film-outline' as const, title: 'Animations', go: () => router.push('/animations') }, { icon: 'library-outline' as const, title: 'Classics', go: () => router.push('/classics') }, { icon: 'people-outline' as const, title: 'Reading circle', go: () => router.push('/reading-circle') }, ...(works.length ? [{ icon: 'shuffle' as const, title: 'Surprise me', go: () => { const work = works[Math.floor(Math.random() * works.length)]; if (work) router.push({ pathname: '/work/[id]', params: { id: work.id } }); } }] : [])].map(item => <MotionPressable key={item.title} accessibilityRole="button" onPress={item.go} style={{ flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 14, minHeight: 40, borderRadius: 20, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}><Ionicons name={item.icon} size={16} color={c.goldLight} /><Text style={{ fontFamily: f.semibold, fontSize: 12, color: c.text }}>{item.title}</Text></MotionPressable>)}</FilterBar><SeasonGreeting /><Spotlight key={featured.map(w => w.id).join(',')} works={featured} width={width - 48} /><ContinueReading /></>}
      <FilterBar>{filters.map(v => <FilterChip key={v} label={v} selected={v === filter} onPress={() => setFilter(v)} />)}</FilterBar>
      {genres.length > 1 && <FilterBar>{['All', ...genres].map(v => <FilterChip key={v} label={v} selected={genre === v} onPress={() => setGenre(v)} />)}</FilterBar>}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}><View style={{ flex: 1 }}><Text style={type.heading}>{search ? 'Your discoveries' : 'The reading room'}</Text><Text style={type.small}>{page.loading && !works.length ? 'Finding your worlds…' : `${items.length} ${items.length === 1 ? 'title' : 'titles'}${search.trim() || genre !== 'All' || filter !== 'All worlds' ? ` · ${works.length} in the catalogue` : ' to explore'}`}</Text></View><MotionPressable accessibilityLabel={`Sort by ${sort === 'new' ? 'most read' : 'newest'}`} onPress={() => setSort(sort === 'new' ? 'popular' : 'new')} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 44 }}><Ionicons name="swap-vertical" size={15} color={c.gold} /><Text style={{ color: c.gold, fontFamily: f.semibold, fontSize: 11 }}>{sort === 'new' ? 'Newest' : 'Most read'}</Text></MotionPressable></View>
    </View>}
    renderItem={({ item }) => <WorkCard work={item} width={cardWidth} progress={profile?.readingProgress?.[item.id]?.progress} />}
    ListEmptyComponent={page.loading ? <Busy /> : page.error ? <Notice title="Your worlds couldn’t load." detail={page.error} action="Try again" onAction={() => { void page.reload(); }} /> : <Notice title={search || genre !== 'All' || filter !== 'All worlds' ? 'No worlds found just yet.' : 'New worlds are on the way.'} detail={search || genre !== 'All' || filter !== 'All worlds' ? 'Try a title, creator or genre, or explore the full catalogue.' : 'Pull down to refresh the catalogue.'} action={search || genre !== 'All' || filter !== 'All worlds' ? 'Clear filters' : undefined} onAction={clearFilters} />}
    ListFooterComponent={<View style={{ gap: 14 }}>{page.error && works.length > 0 && <><Text accessibilityRole="alert" style={[type.body, { color: c.danger }]}>{page.error}</Text><Button secondary title="Refresh catalogue" loading={page.loading} onPress={() => { void page.reload(); }} /></>}{hasMore ? <Button secondary title={`Show more · ${items.length - visibleCount} remaining`} onPress={showMore} /> : items.length > 0 && <Text style={[type.small, { textAlign: 'center' }]}>Every world, ready to discover.</Text>}</View>}
  />{focused && !worldsOpen && !tourOpen && <Snowfall />}</SafeAreaView>;
}


function HeaderIcon({ icon, label, count, onPress }: { icon: ComponentProps<typeof Ionicons>['name']; label: string; count: number; onPress: () => void }) {
  const c = useColors();
  return <MotionPressable accessibilityRole="button" accessibilityLabel={count ? `${label}, ${count} new` : label} onPress={onPress} style={{ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface, borderWidth: 1, borderColor: count ? c.gold + '66' : c.border }}>
    <Ionicons name={icon} size={20} color={count ? c.goldLight : c.text} />
    {count > 0 && <View style={{ position: 'absolute', top: -3, right: -3, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: c.clay, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: c.bg }}><Text style={{ fontFamily: f.semibold, fontSize: 9, color: '#fff' }}>{count > 99 ? '99+' : count}</Text></View>}
  </MotionPressable>;
}
