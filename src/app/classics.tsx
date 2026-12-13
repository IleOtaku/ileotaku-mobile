import { useMemo, useState } from 'react';
import { FlatList, Text, View, useWindowDimensions } from 'react-native';
import { fullCatalog } from '@/lib/data';
import { useSession } from '@/providers/Session';
import { useLoad } from '@/hooks/useLoad';
import { FilterBar } from '@/components/FilterBar';
import { FilterChip } from '@/components/FilterChip';
import { Busy, Field, Label, Notice, WorkCard, type } from '@/components/ui';
export default function Classics() {
  const { user, profile } = useSession(), { width } = useWindowDimensions();
  const [search, setSearch] = useState(''), [language, setLanguage] = useState('All'), [sort, setSort] = useState('Title');
  const page = useLoad(signal => fullCatalog(profile?.isAdult, signal), `${user?.uid}:${profile?.isAdult}`);
  const works = useMemo(() => (page.data || []).filter(work => work.isClassic), [page.data]);
  const languages = [...new Set(works.map(work => work.language || 'English'))].sort();
  const items = useMemo(() => works.filter(work => (language === 'All' || (work.language || 'English') === language) && `${work.title} ${work.authorName} ${work.language}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
    .sort((a, b) => sort === 'Author' ? a.authorName.localeCompare(b.authorName) : sort === 'Chapters' ? b.chapterCount - a.chapterCount : a.title.localeCompare(b.title)), [works, language, search, sort]);
  const columns = width >= 700 ? 4 : 2, cardWidth = (width - 48 - (columns - 1) * 16) / columns;
  return <FlatList key={columns} data={items} numColumns={columns} keyExtractor={item => item.id} columnWrapperStyle={{ gap: 16 }} contentContainerStyle={{ padding: 24, gap: 24, paddingBottom: 60 }} refreshing={page.loading} onRefresh={page.reload}
    ListHeaderComponent={<View style={{ gap: 18 }}><Label>STORIES THAT STAY</Label><Text style={type.title}>The classics.</Text><Text style={type.body}>Timeless books, ready to read for free.</Text><Field label="Find a classic" value={search} onChangeText={setSearch} placeholder="Title or author" /><FilterBar>{['All', ...languages].map(value => <FilterChip key={value} label={value} selected={value === language} onPress={() => setLanguage(value)} />)}</FilterBar><FilterBar>{['Title', 'Author', 'Chapters'].map(value => <FilterChip key={value} label={value} selected={value === sort} onPress={() => setSort(value)} />)}</FilterBar><Text style={type.small}>{items.length} books</Text></View>}
    renderItem={({ item }) => <WorkCard work={item} width={cardWidth} />}
    ListEmptyComponent={page.loading ? <Busy /> : <Notice title={page.error ? 'The shelf couldn’t load' : 'No classics found'} detail={page.error || 'Try another title, author or language.'} action={page.error ? 'Retry' : undefined} onAction={page.reload} />} />;
}
