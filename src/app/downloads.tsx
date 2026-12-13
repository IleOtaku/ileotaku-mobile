import { useState, useCallback } from 'react';
import { Alert, FlatList, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useLoad } from '@/hooks/useLoad';
import { useSession } from '@/providers/Session';
import { useDownloads } from '@/providers/Downloads';
import { clearDownloads, deleteDownload, downloadCover, listDownloads } from '@/lib/offlineBooks';
import { readableError } from '@/lib/policy';
import { useColors } from '@/lib/theme';
import { Busy, Button, Label, Notice, type } from '@/components/ui';
import { FilterBar } from '@/components/FilterBar';
import { FilterChip } from '@/components/FilterChip';
export default function Downloads() {
  const { user } = useSession(), c = useColors(), download = useDownloads();
  const [filter, setFilter] = useState('All'), [revision, setRevision] = useState(0);
  const load = useLoad(() => user ? listDownloads(user.uid) : Promise.resolve([]), `${user?.uid}:${download.revision}:${revision}`);
  useFocusEffect(useCallback(() => { setRevision(n => n + 1); }, []));
  if (!user) return <Notice title="Your offline library" detail="Sign in to the account you used to download your books." action="Sign in" onAction={() => router.push('/auth')} />;
  function remove(workId: string, chapterId: string) {
    Alert.alert('Remove saved chapter?', 'You can download it again with Platinum.', [{ text: 'Keep', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => { try { deleteDownload(user!.uid, workId, chapterId); setRevision(n => n + 1); } catch (e) { Alert.alert('Couldn’t remove download', readableError(e)); } } }]);
  }
  const items = load.data ?? [], filtered = items.filter(row => filter === 'All' || (filter === 'Stories' ? row.work.format === 'prose' : row.work.format !== 'prose'));
  return <FlatList data={filtered} keyExtractor={item => `${item.work.id}:${item.chapterId}`} contentContainerStyle={{ padding: 24, gap: 20, paddingBottom: 70 }} ListHeaderComponent={<View style={{ gap: 18 }}><Label>YOUR OFFLINE LIBRARY</Label><Text style={type.title}>Stories that travel{ '\n' }with you.</Text><Text style={type.body}>Open saved chapters here, even without data. Downloads stay on this phone for this account.</Text><Text style={type.small}>{items.length} chapters · {(items.reduce((n, item) => n + item.sizeBytes, 0) / 1024 ** 2).toFixed(1)} MB</Text><FilterBar>{['All', 'Stories', 'Comics'].map(value => <FilterChip key={value} label={value} selected={filter === value} onPress={() => setFilter(value)} />)}</FilterBar>{download.busy && <><Text accessibilityLiveRegion="polite" style={type.body}>{download.progress?.title} · {download.progress?.completed}/{download.progress?.total} chapters saved</Text><Button secondary title="Stop download" onPress={download.cancel} /></>}{!!download.error && <Text accessibilityRole="alert" style={type.body}>{download.error}</Text>}{items.length > 0 && <Button secondary title="Remove all downloads" disabled={download.busy} onPress={() => Alert.alert('Remove all downloaded books?', 'Your online library and reading progress stay saved.', [{ text: 'Keep', style: 'cancel' }, { text: 'Remove all', style: 'destructive', onPress: () => { try { clearDownloads(user.uid); setRevision(n => n + 1); } catch (e) { Alert.alert('Couldn’t clear downloads', readableError(e)); } } }])} />}</View>} renderItem={({ item }) => <View style={{ backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 20, padding: 16, gap: 14 }}><View style={{ flexDirection: 'row', gap: 14 }}><Image source={downloadCover(item)} contentFit="cover" style={{ width: 56, height: 78, borderRadius: 9 }} /><View style={{ flex: 1, gap: 5 }}><Text style={type.heading}>{item.work.title}</Text><Text style={type.body}>{item.list.find(chapter => chapter.id === item.chapterId)?.title || 'Chapter'}</Text><Text style={type.small}>{(item.sizeBytes / 1024 ** 2).toFixed(1)} MB · Saved {new Date(item.downloadedAt).toLocaleDateString()}</Text></View></View><Button title="Read offline" onPress={() => router.push({ pathname: '/read/[workId]/[chapterId]', params: { workId: item.work.id, chapterId: item.chapterId, offline: '1' } })} /><Button secondary title="Remove chapter" disabled={download.busy} onPress={() => remove(item.work.id, item.chapterId)} /></View>} ListEmptyComponent={load.loading ? <Busy /> : <Notice title={load.error ? 'Couldn’t open downloads.' : 'No downloaded chapters yet.'} detail={load.error || 'Open a book and tap Download book. Platinum includes chapter and whole-book downloads.'} action={load.error ? 'Try again' : 'Explore books'} onAction={load.error ? load.reload : () => router.push('/(tabs)')} />} />;
}
