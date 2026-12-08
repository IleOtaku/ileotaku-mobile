import { useCallback, useState } from 'react';
import { Alert, ScrollView, Switch, Text, TextInput, View, useWindowDimensions } from 'react-native';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';
import { router, useFocusEffect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSession } from '@/providers/Session';
import { createList, listWorks, myLists } from '@/lib/readingLists';
import { readableError } from '@/lib/policy';
import { useColors, fonts as f } from '@/lib/theme';
import { Busy, Button, Label, Notice, type } from '@/components/ui';
import { MotionPressable, Reveal } from '@/components/Motion';
import { NativeSheet } from '@/components/NativeSheet';
import { ListCover } from '@/components/discovery/ListCover';
import type { Collection } from '@/shared/webTypes';

/** Your reading lists, each shown as a little fan of its covers. */
export default function ReadingLists() {
  const c = useColors(), { user } = useSession(), { width } = useWindowDimensions();
  const [lists, setLists] = useState<(Collection & { covers: string[] })[] | null>(null), [making, setMaking] = useState(false);
  const [name, setName] = useState(''), [description, setDescription] = useState(''), [isPublic, setPublic] = useState(false), [busy, setBusy] = useState(false);
  const uid = user?.uid;
  const load = useCallback(() => {
    if (!uid) return;
    let live = true;
    void myLists(uid).then(async raw => {
      const withCovers = await Promise.all(raw.map(async l => ({ ...l, covers: (await listWorks({ workIds: l.workIds.slice(0, 3) })).map(w => w.coverImage) })));
      if (live) setLists(withCovers);
    }).catch(() => { if (live) setLists([]); });
    return () => { live = false; };
  }, [uid]);
  useFocusEffect(load);
  if (!user) return <Notice title="Sign in to keep reading lists." action="Step inside" onAction={() => router.push('/auth')} />;
  const make = async () => {
    setBusy(true);
    try { const id = await createList(user.uid, name, description, isPublic); setMaking(false); setName(''); setDescription(''); router.push({ pathname: '/reading-list/[id]', params: { id } }); }
    catch (e) { Alert.alert('Couldn’t make that list', readableError(e)); }
    finally { setBusy(false); }
  };
  const cardWidth = (Math.min(width, 560) - 44 - 14) / 2;
  return <>
    <ScrollView contentContainerStyle={{ padding: 22, gap: 18, paddingBottom: 90 }}>
      <Reveal><Label>READING LISTS</Label><Text style={[type.title, { marginTop: 8 }]}>Shelves of your own<Text style={{ color: c.gold }}>.</Text></Text><Text style={[type.body, { marginTop: 6 }]}>Group works however you like. Keep a list to yourself, or make it public for anyone to follow.</Text></Reveal>
      <Button title="+ New reading list" onPress={() => setMaking(true)} />
      {lists === null ? <Busy /> : lists.length === 0 ? <Text style={[type.body, { textAlign: 'center', paddingVertical: 20 }]}>No lists yet. Make one here, or tap “Add to list” on any work.</Text> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
        {lists?.map((l, i) => <Animated.View key={l.id} entering={FadeInDown.delay(i * 60).springify().damping(15).reduceMotion(ReduceMotion.System)} style={{ width: cardWidth }}>
          <MotionPressable accessibilityRole="button" accessibilityLabel={`Open ${l.name}`} onPress={() => router.push({ pathname: '/reading-list/[id]', params: { id: l.id } })} style={{ padding: 14, borderRadius: 22, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, alignItems: 'center', gap: 10 }}>
            <ListCover covers={l.covers} width={cardWidth - 28} />
            <View style={{ alignSelf: 'stretch', gap: 2 }}>
              <Text numberOfLines={1} style={{ fontFamily: f.semibold, color: c.text, fontSize: 14 }}>{l.name}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><Ionicons name={l.isPublic ? 'globe-outline' : 'lock-closed-outline'} size={11} color={c.dim} /><Text style={[type.small, { fontSize: 11 }]}>{l.workIds.length} work{l.workIds.length === 1 ? '' : 's'}</Text></View>
            </View>
          </MotionPressable>
        </Animated.View>)}
      </View>
    </ScrollView>
    {making ? <NativeSheet title="A new reading list" close={() => setMaking(false)}>
      <View style={{ gap: 12 }}>
        <TextInput value={name} onChangeText={setName} maxLength={80} autoFocus placeholder="Name it" placeholderTextColor={c.dim} accessibilityLabel="List name" style={{ color: c.text, fontFamily: f.body, fontSize: 15, borderRadius: 14, borderWidth: 1, borderColor: c.border, padding: 13, backgroundColor: c.bg }} />
        <TextInput value={description} onChangeText={setDescription} maxLength={300} multiline placeholder="What ties it together? (optional)" placeholderTextColor={c.dim} accessibilityLabel="List description" style={{ minHeight: 80, textAlignVertical: 'top', color: c.text, fontFamily: f.body, fontSize: 15, borderRadius: 14, borderWidth: 1, borderColor: c.border, padding: 13, backgroundColor: c.bg }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Text style={[type.body, { flex: 1 }]}>Anyone can see and follow it</Text><Switch accessibilityLabel="Make this list public" value={isPublic} onValueChange={setPublic} trackColor={{ true: c.gold }} /></View>
        <Button title="Make it" loading={busy} disabled={!name.trim()} onPress={() => { void make(); }} />
      </View>
    </NativeSheet> : null}
  </>;
}
