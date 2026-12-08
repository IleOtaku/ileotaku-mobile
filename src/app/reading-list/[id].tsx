import { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, Share, Switch, Text, TextInput, View, useWindowDimensions } from 'react-native';
import Animated, { FadeInDown, LinearTransition, ReduceMotion, ZoomOut } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSession } from '@/providers/Session';
import { getUserProfile } from '@/lib/people';
import { deleteList, getList, isFollowingList, listWorks, removeFromList, setFollowingList, subscribeListFollowers, updateList } from '@/lib/readingLists';
import { readableError } from '@/lib/policy';
import { useColors, fonts as f } from '@/lib/theme';
import { Busy, Button, Label, Notice, WorkCard, type } from '@/components/ui';
import { MotionPressable } from '@/components/Motion';
import { NativeSheet } from '@/components/NativeSheet';
import { ListCover } from '@/components/discovery/ListCover';
import type { Collection, PublishedSeries } from '@/shared/webTypes';

/** One reading list: its covers, who made it, follow it, and every work in it. */
export default function ReadingList() {
  const c = useColors(), { width } = useWindowDimensions(), { user } = useSession(), { id } = useLocalSearchParams<{ id: string }>();
  const [list, setList] = useState<Collection | null | undefined>(undefined), [works, setWorks] = useState<PublishedSeries[] | null>(null);
  const [owner, setOwner] = useState(''), [following, setFollowing] = useState(false), [followers, setFollowers] = useState(0), [editing, setEditing] = useState(false);
  const [name, setName] = useState(''), [description, setDescription] = useState(''), [isPublic, setPublic] = useState(false), [busy, setBusy] = useState(false);
  const uid = user?.uid;
  const load = useCallback(() => {
    if (!id) return;
    let live = true;
    void getList(id).then(async l => {
      if (!live) return;
      setList(l);
      if (!l) return;
      setName(l.name); setDescription(l.description ?? ''); setPublic(l.isPublic);
      const [w, who] = await Promise.all([listWorks(l), getUserProfile(l.uid).catch(() => null)]);
      if (live) { setWorks(w); setOwner(who?.displayName || (who?.handle ? `@${who.handle}` : '')); }
    });
    return () => { live = false; };
  }, [id]);
  useFocusEffect(load);
  useEffect(() => (id ? subscribeListFollowers(id, setFollowers) : undefined), [id]);
  useEffect(() => { if (id && uid) void isFollowingList(id, uid).then(setFollowing); }, [id, uid]);
  if (list === undefined) return <Busy />;
  if (!list) return <Notice title="This list is private or gone." detail="Only its owner can see a private list." action="Back" onAction={() => router.back()} />;
  const mine = list.uid === uid, columns = width > 700 ? 4 : 3, cardWidth = (Math.min(width, 900) - 44 - (columns - 1) * 12) / columns;
  const follow = async () => {
    if (!uid) { router.push('/auth'); return; }
    const next = !following; setFollowing(next);
    try { await setFollowingList(list.id, uid, next); } catch (e) { setFollowing(!next); Alert.alert('Couldn’t update', readableError(e)); }
  };
  const remove = (work: PublishedSeries) => Alert.alert(`Take ${work.title} off this list?`, undefined, [{ text: 'Keep', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => {
    setWorks(prev => prev?.filter(w => w.id !== work.id) ?? null);
    void removeFromList(list.id, work.id).catch(e => { Alert.alert('Couldn’t remove it', readableError(e)); load(); });
  } }]);
  const save = async () => {
    setBusy(true);
    try { await updateList(list.id, { name, description, isPublic }); setList({ ...list, name: name.trim(), description, isPublic }); setEditing(false); }
    catch (e) { Alert.alert('Couldn’t save', readableError(e)); }
    finally { setBusy(false); }
  };
  const destroy = () => Alert.alert(`Delete ${list.name}?`, 'The works stay where they are; only the list goes.', [{ text: 'Keep it', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { void deleteList(list.id).then(() => router.back()).catch(e => Alert.alert('Couldn’t delete it', readableError(e))); } }]);
  return <>
    <ScrollView contentContainerStyle={{ paddingBottom: 90 }}>
      <LinearGradient colors={[`${c.gold}33`, c.bg]} style={{ padding: 22, paddingTop: 28, alignItems: 'center', gap: 12 }}>
        <ListCover covers={(works ?? []).slice(0, 3).map(w => w.coverImage)} width={190} />
        <Label>{list.isPublic ? 'PUBLIC READING LIST' : 'PRIVATE READING LIST'}</Label>
        <Text style={[type.title, { textAlign: 'center' }]}>{list.name}</Text>
        {list.description ? <Text style={[type.body, { textAlign: 'center' }]}>{list.description}</Text> : null}
        <Text style={type.small}>{owner ? `By ${owner} · ` : ''}{list.workIds.length} work{list.workIds.length === 1 ? '' : 's'} · {followers} follower{followers === 1 ? '' : 's'}</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {mine ? <Button secondary title="Edit" onPress={() => setEditing(true)} /> : <Button title={following ? 'Following ✓' : 'Follow list'} secondary={following} onPress={() => { void follow(); }} />}
          {list.isPublic ? <Button secondary title="Share" onPress={() => { void Share.share({ message: `${list.name} — a reading list on IleOtaku\nhttps://ileotaku.com/collection/${list.id}` }); }} /> : null}
        </View>
      </LinearGradient>
      <View style={{ padding: 22, gap: 12 }}>
        {works === null ? <Busy /> : works.length === 0 ? <Text style={[type.body, { textAlign: 'center' }]}>{mine ? 'Nothing here yet. Open any work and tap “Add to list”.' : 'This list is empty for now.'}</Text> : null}
        {mine && works?.length ? <Text style={[type.small, { textAlign: 'center' }]}>Hold a cover to take it off the list.</Text> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {works?.map((w, i) => <Animated.View key={w.id} entering={FadeInDown.delay(Math.min(i, 12) * 45).springify().damping(15).reduceMotion(ReduceMotion.System)} exiting={ZoomOut} layout={LinearTransition.springify()}>
            <WorkCard work={w} width={cardWidth} onLongPress={mine ? () => remove(w) : undefined} />
          </Animated.View>)}
        </View>
      </View>
    </ScrollView>
    {editing ? <NativeSheet title="Edit list" close={() => setEditing(false)}>
      <View style={{ gap: 12 }}>
        <TextInput value={name} onChangeText={setName} maxLength={80} placeholder="Name" placeholderTextColor={c.dim} accessibilityLabel="List name" style={{ color: c.text, fontFamily: f.body, fontSize: 15, borderRadius: 14, borderWidth: 1, borderColor: c.border, padding: 13, backgroundColor: c.bg }} />
        <TextInput value={description} onChangeText={setDescription} maxLength={300} multiline placeholder="Description" placeholderTextColor={c.dim} accessibilityLabel="List description" style={{ minHeight: 80, textAlignVertical: 'top', color: c.text, fontFamily: f.body, fontSize: 15, borderRadius: 14, borderWidth: 1, borderColor: c.border, padding: 13, backgroundColor: c.bg }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Text style={[type.body, { flex: 1 }]}>Anyone can see and follow it</Text><Switch accessibilityLabel="Make this list public" value={isPublic} onValueChange={setPublic} trackColor={{ true: c.gold }} /></View>
        <Button title="Save" loading={busy} disabled={!name.trim()} onPress={() => { void save(); }} />
        <MotionPressable accessibilityRole="button" onPress={destroy} style={{ flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', padding: 12 }}><Ionicons name="trash-outline" size={16} color={c.danger} /><Text style={{ color: c.danger, fontFamily: f.semibold }}>Delete this list</Text></MotionPressable>
      </View>
    </NativeSheet> : null}
  </>;
}
