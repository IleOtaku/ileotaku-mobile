import { useMemo, useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSession } from '@/providers/Session';
import { catalog } from '@/lib/data';
import { usePaged } from '@/hooks/usePaged';
import { colors as c, fonts as f } from '@/lib/theme';
import { Busy, Button, IconButton, Label, Notice, type, WorkCard } from '@/components/ui';
import { safeMediaUrl } from '@/lib/policy';
const filters = ['For you', 'Stories', 'Comics', 'Originals'] as const;
export default function Explore() {
  const { user, profile } = useSession();
  const { width } = useWindowDimensions();
  const [search, setSearch] = useState(''), [filter, setFilter] = useState<string>('For you');
  const page = usePaged(cursor => catalog(cursor, profile?.isAdult), `${user?.uid ?? 'guest'}:${profile?.isAdult}`);
  const items = useMemo(() => page.items.filter(w => (filter !== 'Stories' || w.format === 'prose') && (filter !== 'Comics' || w.format !== 'prose') && (filter !== 'Originals' || w.source === 'creator') && `${w.title} ${w.authorName} ${(w.genres ?? []).join(' ')}`.toLowerCase().includes(search.toLowerCase())), [page.items, filter, search]);
  const featured = page.items.find(w => w.isFeatured) ?? page.items[0];
  const columns = width >= 700 ? 4 : 2, cardWidth = (width - 48 - (columns - 1) * 16) / columns;
  return <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: c.bg }}><FlatList key={columns} data={items} numColumns={columns} keyExtractor={w => w.id} columnWrapperStyle={{ gap: 16 }} contentContainerStyle={{ padding: 24, gap: 24, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" refreshing={page.loading && !!page.items.length} onRefresh={page.refresh}
    ListHeaderComponent={<View style={{ gap: 24 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><View><Text style={{ fontFamily: f.title, fontSize: 23, color: c.goldLight }}>ÍléOtaku<Text style={{ color: c.clay }}>.</Text></Text><Text style={type.small}>A home for every imagination.</Text></View><IconButton name="person-outline" label="Open your profile" onPress={() => router.push('/(tabs)/profile')} /></View>
      <View><Label>DISCOVER YOUR NEXT OBSESSION</Label><Text style={[type.title, { marginTop: 9 }]}>Stories that stay{ '\n' }with you.</Text></View>
      {featured && !search && <Pressable accessibilityRole="button" accessibilityLabel={`Discover ${featured.title}`} onPress={() => router.push({ pathname: '/work/[id]', params: { id: featured.id } })} style={{ borderRadius: 24, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, overflow: 'hidden', flexDirection: 'row', minHeight: 196 }}>
        <View style={{ flex: 1, padding: 22, gap: 12 }}><Label>IN THE SPOTLIGHT</Label><Text style={[type.heading, { fontSize: 23 }]} numberOfLines={3}>{featured.title}</Text><Text style={type.small} numberOfLines={1}>By {featured.authorName}</Text><View style={{ flexDirection: 'row', gap: 7, alignItems: 'center', marginTop: 'auto' }}><Text style={{ color: c.gold, fontFamily: f.semibold, fontSize: 12 }}>Enter this world</Text><Ionicons name="arrow-forward" color={c.gold} size={16} /></View></View><Image source={safeMediaUrl(featured.coverImage)} style={{ width: '37%' }} contentFit="cover" /></Pressable>}
      <View style={{ backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: 16, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', gap: 10 }}><Ionicons name="search-outline" size={19} color={c.muted} /><TextInput accessibilityLabel="Search loaded titles, creators and genres" placeholder="Search these titles…" placeholderTextColor={c.dim} value={search} onChangeText={setSearch} style={{ flex: 1, paddingVertical: 15, color: c.text, fontFamily: f.body }} />{search ? <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setSearch('')} style={{ padding: 8 }}><Ionicons name="close" color={c.muted} size={18} /></Pressable> : null}</View>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{filters.map(v => <Pressable key={v} accessibilityRole="button" accessibilityState={{ selected: v === filter }} onPress={() => setFilter(v)} style={{ paddingHorizontal: 15, paddingVertical: 10, backgroundColor: v === filter ? c.gold : c.surface, borderRadius: 24, borderWidth: 1, borderColor: v === filter ? c.gold : c.border }}><Text style={{ fontFamily: f.semibold, color: v === filter ? c.bg : c.muted, fontSize: 11 }}>{v}</Text></Pressable>)}</View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text style={type.heading}>{search ? 'Your discoveries' : 'A new world awaits'}</Text><Text style={type.small}>{items.length} titles</Text></View>
    </View>}
    renderItem={({ item }) => <WorkCard work={item} width={cardWidth} />}
    ListEmptyComponent={page.loading ? <Busy /> : <Notice title={search ? 'No matches in these titles.' : 'New worlds are on the way.'} detail={search ? 'Load more titles, or try another search.' : 'Pull down to refresh the library.'} />}
    ListFooterComponent={<View style={{ gap: 14 }}>{page.error && <Text accessibilityRole="alert" style={[type.body, { color: c.danger }]}>{page.error}</Text>}{page.hasMore || page.error ? <Button secondary title={page.error ? 'Try again' : 'Discover more'} loading={page.loading} onPress={() => { void page.more(); }} /> : <Text style={[type.small, { textAlign: 'center' }]}>You’re all caught up. A good time to start reading.</Text>}</View>}
  /></SafeAreaView>;
}
