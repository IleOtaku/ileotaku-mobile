import { useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import { router, useIsFocused } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { myCollections } from '@/lib/collections';
import { useSession } from '@/providers/Session';
import { useLoad } from '@/hooks/useLoad';
import { useColors } from '@/lib/theme';
import { CollectionEditor } from '@/components/CollectionEditor';
import { Busy, Button, Label, Notice, type } from '@/components/ui';
import { MotionPressable } from '@/components/Motion';
export default function Collections() {
  const { user } = useSession(), c = useColors(), [creating, setCreating] = useState(false);
  const focused = useIsFocused();
  const load = useLoad(() => user && focused ? myCollections(user.uid) : Promise.resolve([]), `${user?.uid || 'guest'}:${focused}`);
  if (!user) return <Notice title="A shelf of your own." detail="Sign in to make collections that sync with your web library." action="Sign in" onAction={() => router.push('/auth')} />;
  return <><FlatList data={load.data || []} keyExtractor={row => row.id} contentContainerStyle={{ padding: 24, gap: 16, paddingBottom: 60 }} refreshing={load.loading} onRefresh={load.reload}
    ListHeaderComponent={<View style={{ gap: 15, marginBottom: 10 }}><Label>YOUR CURATED WORLDS</Label><Text style={type.title}>Made of your{'\n'}favourites.</Text><Text style={type.body}>Private reading lists or a collection worth sharing. The same shelves on your phone and the web.</Text><Button title="Create a collection" onPress={() => setCreating(true)} /></View>}
    ListEmptyComponent={load.loading ? <Busy /> : <Notice title={load.error ? 'Collections couldn’t load.' : 'Your first shelf starts here.'} detail={load.error || 'Save a few worlds, then bring them together.'} action={load.error ? 'Try again' : undefined} onAction={load.reload} />}
    renderItem={({ item }) => <MotionPressable onPress={() => router.push({ pathname: '/collection/[id]', params: { id: item.id } })} style={{ backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: 22, padding: 20, flexDirection: 'row', alignItems: 'center', gap: 16 }}><Ionicons name={item.isPublic ? 'planet-outline' : 'lock-closed-outline'} size={28} color={c.gold} /><View style={{ flex: 1, gap: 6 }}><Text style={type.heading}>{item.name}</Text><Text style={type.small}>{item.workIds.length} titles · {item.isPublic ? 'Public' : 'Only you'}</Text>{!!item.description && <Text numberOfLines={2} style={type.small}>{item.description}</Text>}</View><Ionicons name="arrow-forward" color={c.gold} size={20} /></MotionPressable>} />
    {creating && <CollectionEditor close={() => setCreating(false)} saved={id => { setCreating(false); void load.reload(); router.push({ pathname: '/collection/[id]', params: { id } }); }} />}
  </>;
}
