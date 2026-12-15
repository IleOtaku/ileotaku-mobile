import { FilterBar } from '@/components/FilterBar';
import { FilterChip } from '@/components/FilterChip';
import { useMemo, useState } from 'react';
import { Alert, FlatList, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSession } from '@/providers/Session';
import { libraryWorks, saveToLibrary } from '@/lib/data';
import { filterLibrary, readingStatus } from '@/lib/experience';
import { useLoad } from '@/hooks/useLoad';
import { useColors, fonts as f } from '@/lib/theme';
import { Busy, IconButton, Label, Notice, type, WorkCard } from '@/components/ui';
import { MotionPressable, Reveal } from '@/components/Motion';
import { ContinueReading } from '@/components/discovery/ContinueReading';
import { ShortcutTiles } from '@/components/ShortcutTiles';
import { readableError } from '@/lib/policy';
import type { PublishedSeries } from '@/shared/webTypes';
const statuses = ['All', 'Reading', 'Unread', 'Finished'] as const;
export default function Library() {
  const c = useColors();

  const { user, profile } = useSession();
  const [status, setStatus] = useState<string>('All'), [search, setSearch] = useState(''), [sort, setSort] = useState<'recent' | 'title'>('recent');
  const ids = profile?.readingList ?? [];
  const load = useLoad(() => user ? libraryWorks(ids, profile?.isAdult) : Promise.resolve([]), `${user?.uid ?? 'guest'}:${JSON.stringify(ids)}:${profile?.isAdult}`);
  const { width } = useWindowDimensions(); const columns = width >= 700 ? 4 : 2;
  const progress = profile?.readingProgress ?? {};
  const items = useMemo(() => filterLibrary(load.data ?? [], profile?.readingProgress ?? {}, status, search, sort), [load.data, profile?.readingProgress, status, search, sort]);
  function options(work: PublishedSeries) {
    if (!user) return;
    Alert.alert(work.title, 'Remove this title from your saved library?', [{ text: 'Keep it', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => { void saveToLibrary(user.uid, work.id, true).catch(e => Alert.alert('Couldn’t remove title', readableError(e))); } }]);
  }
  if (!user) return <Notice title="Make a little room for wonder." detail="Sign in to find your saved books and pick up where you left off on any device." action="Sign in" onAction={() => router.push('/auth')} />;
  return <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: c.bg }}><FlatList key={columns} data={items} numColumns={columns} columnWrapperStyle={{ gap: 16 }} contentContainerStyle={{ padding: 24, gap: 24, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" refreshing={load.loading && !!load.data} onRefresh={load.reload} keyExtractor={item => item.id} ListHeaderComponent={<View style={{ gap: 24 }}>
    <Reveal><View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><View><Label>YOUR PERSONAL ESCAPE</Label><Text style={[type.title, { marginTop: 9 }]}>The worlds{ '\n' }you keep<Text style={{ color: c.gold }}>.</Text></Text></View></View></Reveal>
    <View style={{ flexDirection: 'row', borderRadius: 20, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, paddingVertical: 20 }}>{[['Saved', load.data?.length ?? 0], ['Reading', (load.data ?? []).filter(w => readingStatus(progress[w.id]) === 'Reading').length], ['Finished', (load.data ?? []).filter(w => readingStatus(progress[w.id]) === 'Finished').length]].map(([name, value]) => <View key={name} style={{ flex: 1, alignItems: 'center', gap: 5 }}><Text style={{ fontFamily: f.title, color: name === 'Reading' ? c.goldLight : c.text, fontSize: 24 }}>{value}</Text><Text style={type.small}>{name}</Text></View>)}</View>
    <ShortcutTiles items={[{ icon: 'trophy-outline', title: 'Goals', onPress: () => router.push('/reading-goals') }, { icon: 'albums-outline', title: 'Lists', onPress: () => router.push('/reading-lists') }, { icon: 'cloud-download-outline', title: 'Offline', onPress: () => router.push('/downloads') }, { icon: 'time-outline', title: 'History', onPress: () => router.push('/reading-history') }, { icon: 'bookmark-outline', title: 'Saved posts', onPress: () => router.push('/saved') }]} />
    <ContinueReading />
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.surface, borderRadius: 16, borderWidth: 1, borderColor: c.border, paddingHorizontal: 15 }}><Ionicons name="search-outline" color={c.muted} size={18} /><TextInput accessibilityLabel="Search your saved library" placeholder="Find a world you saved…" placeholderTextColor={c.dim} value={search} onChangeText={setSearch} style={{ flex: 1, paddingVertical: 15, color: c.text, fontFamily: f.body }} />{search && <IconButton name="close" label="Clear library search" onPress={() => setSearch('')} />}</View>
    <FilterBar>{statuses.map(value => <FilterChip key={value} label={value} selected={status === value} onPress={() => setStatus(value)} />)}</FilterBar>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text style={type.small}>Hold a cover for library options.</Text><MotionPressable accessibilityLabel={`Sort library by ${sort === 'recent' ? 'title' : 'last read'}`} onPress={() => setSort(sort === 'recent' ? 'title' : 'recent')} style={{ paddingVertical: 14, flexDirection: 'row', gap: 5, alignItems: 'center' }}><Ionicons name="swap-vertical" color={c.gold} size={14} /><Text style={{ fontFamily: f.semibold, fontSize: 11, color: c.gold }}>{sort === 'recent' ? 'Last read' : 'A–Z'}</Text></MotionPressable></View>
    {load.error && !!load.data?.length && <Text accessibilityRole="alert" style={[type.body, { color: c.danger }]}>{load.error}</Text>}
  </View>} renderItem={({ item }) => <WorkCard work={item} width={(width - 48 - (columns - 1) * 16) / columns} progress={progress[item.id]?.progress} onLongPress={() => options(item)} />} ListEmptyComponent={load.loading ? <Busy /> : <Notice title={load.error ? 'Couldn’t load your library.' : search || status !== 'All' ? 'No worlds on this shelf yet.' : 'A blank page, for now.'} detail={load.error || (search || status !== 'All' ? 'Try another shelf or search.' : 'Save a book from Explore. It will be right here when you need an escape.')} action={load.error ? 'Try again' : 'Explore stories'} onAction={load.error ? load.reload : () => router.push('/(tabs)')} />} /></SafeAreaView>;
}
