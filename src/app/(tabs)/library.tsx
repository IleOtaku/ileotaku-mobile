import { FlatList, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useSession } from '@/providers/Session';
import { libraryWorks } from '@/lib/data';
import { useLoad } from '@/hooks/useLoad';
import { colors as c } from '@/lib/theme';
import { Busy, Label, Notice, type, WorkCard } from '@/components/ui';
export default function Library() {
  const { user, profile } = useSession();
  const ids = profile?.readingList ?? [];
  const load = useLoad(() => user ? libraryWorks(ids, profile?.isAdult) : Promise.resolve([]), `${user?.uid ?? 'guest'}:${JSON.stringify(ids)}:${profile?.isAdult}`);
  const { width } = useWindowDimensions(); const columns = width >= 700 ? 4 : 2;
  if (!user) return <Notice title="Make a little room for wonder." detail="Sign in to find your saved books and pick up where you left off on any device." action="Sign in" onAction={() => router.push('/auth')} />;
  return <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: c.bg }}><FlatList key={columns} data={load.data ?? []} numColumns={columns} columnWrapperStyle={{ gap: 16 }} contentContainerStyle={{ padding: 24, gap: 24, paddingBottom: 40 }} refreshing={load.loading && !!load.data} onRefresh={load.reload} keyExtractor={item => item.id} ListHeaderComponent={<View style={{ gap: 10 }}><Label>YOUR PERSONAL ESCAPE</Label><Text style={type.title}>The worlds{ '\n' }you keep.</Text><Text style={type.body}>Saved on one device. Waiting on every other.</Text></View>} renderItem={({ item }) => <WorkCard work={item} width={(width - 48 - (columns - 1) * 16) / columns} progress={profile?.readingProgress?.[item.id]?.progress} />} ListEmptyComponent={load.loading ? <Busy /> : <Notice title={load.error ? 'Couldn’t load your library.' : 'A blank page, for now.'} detail={load.error || 'Save a book from Explore. It will be right here when you need an escape.'} action={load.error ? 'Try again' : 'Find your next read'} onAction={load.error ? load.reload : () => router.push('/(tabs)')} />} /></SafeAreaView>;
}
