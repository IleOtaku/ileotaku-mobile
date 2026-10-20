import { useRef, useState } from 'react';
import { Alert, FlatList, Share, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSession } from '@/providers/Session';
import { useLoad } from '@/hooks/useLoad';
import { addCollectionWork, changeCollection, collectionFollowed, followCollection, getCollection, moveCollectionWork } from '@/lib/collections';
import { libraryWorks } from '@/lib/data';
import { readableError } from '@/lib/policy';
import { useColors } from '@/lib/theme';
import { CollectionEditor } from '@/components/CollectionEditor';
import { NativeSheet } from '@/components/NativeSheet';
import { Busy, Button, Field, Label, Notice, type, WorkCard } from '@/components/ui';
export default function CollectionDetail() {
  const { id } = useLocalSearchParams<{ id: string }>(), { user, profile } = useSession(), c = useColors();
  const [edit, setEdit] = useState(false), [add, setAdd] = useState(false), [search, setSearch] = useState(''), [busy, setBusy] = useState(false), lock = useRef(false);
  const load = useLoad(async () => { const list = await getCollection(id); if (!list) return null; const works = await libraryWorks(list.workIds, profile?.isAdult); const followed = user && list.isPublic && list.uid !== user.uid ? await collectionFollowed(user.uid, id) : false; return { list, works, followed }; }, `${id}:${user?.uid || 'guest'}:${profile?.isAdult}`);
  const library = useLoad(() => user && add ? libraryWorks(profile?.readingList || [], profile?.isAdult) : Promise.resolve([]), `${user?.uid}:${add}:${JSON.stringify(profile?.readingList)}:${profile?.isAdult}`);
  async function act(operation: () => Promise<unknown>) { if (lock.current) return; lock.current = true; setBusy(true); try { await operation(); await load.reload(); } catch (error) { Alert.alert('Couldn’t update collection', readableError(error)); } finally { lock.current = false; setBusy(false); } }
  if (load.loading && !load.data) return <Busy />;
  if (load.error || !load.data) return <Notice title="This collection couldn’t open." detail={load.error || 'It may be private or no longer available.'} action="Try again" onAction={load.reload} />;
  const { list, works, followed } = load.data, owner = user?.uid === list.uid;
  return <><FlatList data={works} keyExtractor={row => row.id} contentContainerStyle={{ padding: 24, gap: 24, paddingBottom: 70 }} refreshing={load.loading} onRefresh={load.reload}
    ListHeaderComponent={<View style={{ gap: 16 }}><Label>{list.isPublic ? 'A SHARED COLLECTION' : 'YOUR PRIVATE COLLECTION'}</Label><Text style={type.title}>{list.name}</Text>{!!list.description && <Text style={type.body}>{list.description}</Text>}<Text style={type.small}>{list.workIds.length} saved titles{works.length < list.workIds.length ? ' · Some titles are unavailable for this account.' : ''}</Text>
      {owner ? <><Button title="Add from my library" onPress={() => setAdd(true)} disabled={busy} /><Button secondary title="Name, description & privacy" onPress={() => setEdit(true)} disabled={busy} /></> : list.isPublic && <Button title={followed ? 'Following ✓' : 'Follow collection'} disabled={busy} onPress={() => user ? void act(() => followCollection(user.uid, id, followed)) : router.push('/auth')} />}
      {list.isPublic && <Button secondary title="Share collection" onPress={() => { void Share.share({ message: `${list.name} · https://ileotaku.com/collection/${encodeURIComponent(id)}` }).catch(error => Alert.alert('Couldn’t share', readableError(error))); }} />}
      {owner && <Text style={type.small}>Move titles up or down to put this shelf in your own order.</Text>}
    </View>}
    ListEmptyComponent={<Notice title="There’s room for a world here." detail="The owner can add titles from their saved library." />}
    ListFooterComponent={owner ? <Button secondary title="Delete this collection" disabled={busy} onPress={() => Alert.alert('Delete this collection?', 'Your saved library and reading progress are kept.', [{ text: 'Keep it', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { if (user) void act(async () => { await changeCollection(user.uid, id, () => null); router.back(); }); } }])} /> : undefined}
    renderItem={({ item, index }) => <View style={{ flexDirection: 'row', gap: 22, padding: 16, borderRadius: 20, backgroundColor: c.surface }}><WorkCard work={item} width={110} /><View style={{ flex: 1, gap: 10, justifyContent: 'center' }}><Text style={type.small}>POSITION {list.workIds.indexOf(item.id) + 1}</Text>{owner && user && <><Button secondary title="Move up ↑" disabled={busy || index === 0} onPress={() => { void act(() => moveCollectionWork(user.uid, id, item.id, -1)); }} /><Button secondary title="Move down ↓" disabled={busy || index === works.length - 1} onPress={() => { void act(() => moveCollectionWork(user.uid, id, item.id, 1)); }} /><Button secondary title="Remove from list" disabled={busy} onPress={() => { void act(() => changeCollection(user.uid, id, current => ({ workIds: current.workIds.filter(value => value !== item.id) }))); }} /></>}</View></View>} />
    {edit && <CollectionEditor value={list} close={() => setEdit(false)} saved={() => { setEdit(false); void load.reload(); }} />}
    {add && <NativeSheet title="Add a world" close={() => setAdd(false)}><Field label="Search saved titles" value={search} onChangeText={setSearch} />{library.loading ? <Busy /> : library.error ? <Text style={type.body}>{library.error}</Text> : (library.data || []).filter(work => !list.workIds.includes(work.id) && work.title.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())).map(work => <Button key={work.id} secondary title={work.title} disabled={busy} onPress={() => { if (user) void act(() => addCollectionWork(user.uid, id, work.id)); }} />)}<Text style={type.small}>Titles already in this collection are hidden. Save more titles from Explore to add them here.</Text></NativeSheet>}
  </>;
}
