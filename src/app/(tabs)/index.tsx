import { SeasonGreeting, Snowfall } from '@/components/season/Season';
import { StoriesBar } from '@/components/stories/StoriesBar';
import { SocialShortcuts } from '@/components/SocialShortcuts';
import { useEffect, useMemo, useState } from 'react';
import { DeviceEventEmitter, FlatList, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useIsFocused } from 'expo-router';
import { AmbientOrbits } from '@/components/AmbientOrbits';
import { AnimationShortcut } from '@/components/animation/AnimationShortcut';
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
  return <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: c.bg }}><AmbientOrbits active={focused && !worldsOpen && !tourOpen} /><FlatList key={columns} data={items.slice(0, visibleCount)} numColumns={columns} keyExtractor={w => w.id} columnWrapperStyle={{ gap: 16 }} contentContainerStyle={{ padding: 24, gap: 24, paddingBottom: 130 }} keyboardShouldPersistTaps="handled" refreshing={page.loading && !!works.length} onRefresh={() => { void page.reload(); }}
    ListHeaderComponent={<View style={{ gap: 24 }}>

      <Reveal delay={50}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><BrandMark size={32} /><Label>{firstName ? `WELCOME HOME, ${firstName.toLocaleUpperCase()}.` : 'YOUR IMAGINATION, AT HOME.'}</Label></View><Text style={[type.title, { marginTop: 9, fontSize: 34, lineHeight: 39 }]}>Find your{ '\n' }next obsession<Text style={{ color: c.gold }}>.</Text></Text></Reveal>
      {!search && <><SeasonGreeting /><SocialShortcuts /><StoriesBar /><AnimationShortcut /><Spotlight key={featured.map(w => w.id).join(',')} works={featured} width={width - 48} /><ContinueReading />{works.length > 0 && <MotionPressable accessibilityLabel="Surprise me with a title" onPress={() => { const work = works[Math.floor(Math.random() * works.length)]; if (work) router.push({ pathname: '/work/[id]', params: { id: work.id } }); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 13, padding: 17, backgroundColor: c.surface, borderRadius: 18, borderWidth: 1, borderColor: c.border }}><Ionicons name="shuffle" size={24} color={c.gold} /><View style={{ flex: 1 }}><Text style={{ fontFamily: f.title, color: c.text, fontSize: 14 }}>Let fate choose a world</Text><Text style={type.small}>A little discovery, just for you.</Text></View><Ionicons name="arrow-forward" color={c.gold} size={18} /></MotionPressable>}</>}
      <View style={{ backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: 16, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', gap: 10 }}><Ionicons name="search-outline" size={19} color={c.muted} /><TextInput accessibilityLabel="Search the full catalogue" placeholder="Search every title, creator, genre…" placeholderTextColor={c.dim} value={search} onChangeText={setSearch} returnKeyType="search" style={{ flex: 1, paddingVertical: 15, color: c.text, fontFamily: f.body }} />{search ? <IconButton name="close" label="Clear search" onPress={() => setSearch('')} /> : null}</View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>{filters.map(v => <MotionPressable key={v} accessibilityState={{ selected: v === filter }} onPress={() => setFilter(v)} style={{ paddingHorizontal: 16, paddingVertical: 12, backgroundColor: v === filter ? c.gold : c.surface, borderRadius: 24, borderWidth: 1, borderColor: v === filter ? c.gold : c.border }}><Text style={{ fontFamily: f.semibold, color: v === filter ? c.bg : c.muted, fontSize: 11 }}>{v}</Text></MotionPressable>)}</ScrollView>
      {genres.length > 1 && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 16 }}>{['All', ...genres].map(v => <MotionPressable key={v} accessibilityState={{ selected: v === genre }} onPress={() => setGenre(v)} style={{ minHeight: 44, justifyContent: 'center', borderBottomWidth: 2, borderColor: genre === v ? c.gold : 'transparent' }}><Text style={{ color: genre === v ? c.goldLight : c.dim, fontFamily: f.semibold, fontSize: 11 }}>{v}</Text></MotionPressable>)}</ScrollView>}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}><View style={{ flex: 1 }}><Text style={type.heading}>{search ? 'Your discoveries' : 'The reading room'}</Text><Text style={type.small}>{page.loading && !works.length ? 'Finding your worlds…' : `${items.length} ${items.length === 1 ? 'title' : 'titles'}${search.trim() || genre !== 'All' || filter !== 'All worlds' ? ` · ${works.length} in the catalogue` : ' to explore'}`}</Text></View><MotionPressable accessibilityLabel={`Sort by ${sort === 'new' ? 'most read' : 'newest'}`} onPress={() => setSort(sort === 'new' ? 'popular' : 'new')} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 44 }}><Ionicons name="swap-vertical" size={15} color={c.gold} /><Text style={{ color: c.gold, fontFamily: f.semibold, fontSize: 11 }}>{sort === 'new' ? 'Newest' : 'Most read'}</Text></MotionPressable></View>
    </View>}
    renderItem={({ item }) => <WorkCard work={item} width={cardWidth} progress={profile?.readingProgress?.[item.id]?.progress} />}
    ListEmptyComponent={page.loading ? <Busy /> : page.error ? <Notice title="Your worlds couldn’t load." detail={page.error} action="Try again" onAction={() => { void page.reload(); }} /> : <Notice title={search || genre !== 'All' || filter !== 'All worlds' ? 'No worlds found just yet.' : 'New worlds are on the way.'} detail={search || genre !== 'All' || filter !== 'All worlds' ? 'Try a title, creator or genre, or explore the full catalogue.' : 'Pull down to refresh the catalogue.'} action={search || genre !== 'All' || filter !== 'All worlds' ? 'Clear filters' : undefined} onAction={clearFilters} />}
    ListFooterComponent={<View style={{ gap: 14 }}>{page.error && works.length > 0 && <><Text accessibilityRole="alert" style={[type.body, { color: c.danger }]}>{page.error}</Text><Button secondary title="Refresh catalogue" loading={page.loading} onPress={() => { void page.reload(); }} /></>}{hasMore ? <Button secondary title={`Show more · ${items.length - visibleCount} remaining`} onPress={showMore} /> : items.length > 0 && <Text style={[type.small, { textAlign: 'center' }]}>Every world, ready to discover.</Text>}</View>}
  />{focused && !worldsOpen && !tourOpen && <Snowfall />}</SafeAreaView>;
}

