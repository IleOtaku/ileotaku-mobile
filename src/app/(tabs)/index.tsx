import { useMemo, useState } from 'react';
import { FlatList, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSession } from '@/providers/Session';
import { catalog } from '@/lib/data';
import { usePaged } from '@/hooks/usePaged';
import { colors as c, fonts as f } from '@/lib/theme';
import { Busy, Button, IconButton, Label, Notice, type, WorkCard } from '@/components/ui';
import { MotionPressable, Reveal } from '@/components/Motion';
import { Spotlight } from '@/components/discovery/Spotlight';
import { ContinueReading } from '@/components/discovery/ContinueReading';
const filters = ['All worlds', 'Stories', 'Comics', 'Originals'] as const;
export default function Explore() {
  const { user, profile } = useSession(), { width } = useWindowDimensions();
  const [search, setSearch] = useState(''), [filter, setFilter] = useState<string>('All worlds'), [genre, setGenre] = useState('All'), [sort, setSort] = useState<'new' | 'popular'>('new');
  const page = usePaged(cursor => catalog(cursor, profile?.isAdult), `${user?.uid ?? 'guest'}:${profile?.isAdult}`);
  const items = useMemo(() => page.items.filter(w => (filter !== 'Stories' || w.format === 'prose') && (filter !== 'Comics' || w.format !== 'prose') && (filter !== 'Originals' || w.source === 'creator') && (genre === 'All' || w.genres?.includes(genre)) && `${w.title} ${w.authorName} ${(w.genres ?? []).join(' ')}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())).sort((a, b) => sort === 'popular' ? (b.totalReads ?? 0) - (a.totalReads ?? 0) : 0), [page.items, filter, search, genre, sort]);
  const featured = [...page.items.filter(w => w.isFeatured), ...page.items.filter(w => !w.isFeatured)].slice(0, 5);
  const genres = [...new Set(page.items.flatMap(w => w.genres ?? []))].sort().slice(0, 12);
  const columns = width >= 700 ? 4 : 2, cardWidth = (width - 48 - (columns - 1) * 16) / columns;
  const firstName = profile?.displayName?.split(' ')[0];
  return <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: c.bg }}><FlatList key={columns} data={items} numColumns={columns} keyExtractor={w => w.id} columnWrapperStyle={{ gap: 16 }} contentContainerStyle={{ padding: 24, gap: 24, paddingBottom: 130 }} keyboardShouldPersistTaps="handled" refreshing={page.loading && !!page.items.length} onRefresh={page.refresh}
    ListHeaderComponent={<View style={{ gap: 24 }}>

      <Reveal delay={50}><Label>{firstName ? `WELCOME HOME, ${firstName.toLocaleUpperCase()}.` : 'YOUR IMAGINATION, AT HOME.'}</Label><Text style={[type.title, { marginTop: 9, fontSize: 34, lineHeight: 39 }]}>Find your{ '\n' }next obsession<Text style={{ color: c.gold }}>.</Text></Text></Reveal>
      {!search && <><Spotlight key={featured.map(w => w.id).join(',')} works={featured} width={width - 48} /><ContinueReading />{page.items.length > 0 && <MotionPressable accessibilityLabel="Surprise me with a title" onPress={() => { const work = page.items[Math.floor(Math.random() * page.items.length)]; if (work) router.push({ pathname: '/work/[id]', params: { id: work.id } }); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 13, padding: 17, backgroundColor: c.surface, borderRadius: 18, borderWidth: 1, borderColor: c.border }}><Ionicons name="shuffle" size={24} color={c.gold} /><View style={{ flex: 1 }}><Text style={{ fontFamily: f.title, color: c.text, fontSize: 14 }}>Let fate choose a world</Text><Text style={type.small}>A little discovery, just for you.</Text></View><Ionicons name="arrow-forward" color={c.gold} size={18} /></MotionPressable>}</>}
      <View style={{ backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: 16, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', gap: 10 }}><Ionicons name="search-outline" size={19} color={c.muted} /><TextInput accessibilityLabel="Search loaded titles, creators and genres" placeholder="Titles, creators, genres…" placeholderTextColor={c.dim} value={search} onChangeText={setSearch} returnKeyType="search" style={{ flex: 1, paddingVertical: 15, color: c.text, fontFamily: f.body }} />{search ? <IconButton name="close" label="Clear search" onPress={() => setSearch('')} /> : null}</View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>{filters.map(v => <MotionPressable key={v} accessibilityState={{ selected: v === filter }} onPress={() => setFilter(v)} style={{ paddingHorizontal: 16, paddingVertical: 12, backgroundColor: v === filter ? c.gold : c.surface, borderRadius: 24, borderWidth: 1, borderColor: v === filter ? c.gold : c.border }}><Text style={{ fontFamily: f.semibold, color: v === filter ? c.bg : c.muted, fontSize: 11 }}>{v}</Text></MotionPressable>)}</ScrollView>
      {genres.length > 1 && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 16 }}>{['All', ...genres].map(v => <MotionPressable key={v} accessibilityState={{ selected: v === genre }} onPress={() => setGenre(v)} style={{ minHeight: 44, justifyContent: 'center', borderBottomWidth: 2, borderColor: genre === v ? c.gold : 'transparent' }}><Text style={{ color: genre === v ? c.goldLight : c.dim, fontFamily: f.semibold, fontSize: 11 }}>{v}</Text></MotionPressable>)}</ScrollView>}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}><View style={{ flex: 1 }}><Text style={type.heading}>{search ? 'Your discoveries' : 'The reading room'}</Text><Text style={type.small}>{items.length} of {page.items.length} loaded titles</Text></View><MotionPressable accessibilityLabel={`Sort by ${sort === 'new' ? 'most read' : 'newest'}`} onPress={() => setSort(sort === 'new' ? 'popular' : 'new')} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 44 }}><Ionicons name="swap-vertical" size={15} color={c.gold} /><Text style={{ color: c.gold, fontFamily: f.semibold, fontSize: 11 }}>{sort === 'new' ? 'Newest' : 'Most read'}</Text></MotionPressable></View>
    </View>}
    renderItem={({ item }) => <WorkCard work={item} width={cardWidth} progress={profile?.readingProgress?.[item.id]?.progress} />}
    ListEmptyComponent={page.loading ? <Busy /> : <Notice title={search || genre !== 'All' || filter !== 'All worlds' ? 'Your next world is still out there.' : 'New worlds are on the way.'} detail="Try another filter, load more titles, or pull down to refresh." />}
    ListFooterComponent={<View style={{ gap: 14 }}>{page.error && <Text accessibilityRole="alert" style={[type.body, { color: c.danger }]}>{page.error}</Text>}{page.hasMore || page.error ? <Button secondary title={page.error ? 'Try again' : 'Discover more'} loading={page.loading} onPress={() => { void page.more(); }} /> : <Text style={[type.small, { textAlign: 'center' }]}>You’re all caught up. A good time to start reading.</Text>}</View>}
  /></SafeAreaView>;
}
