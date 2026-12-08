import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Switch, Text, TextInput, View } from 'react-native';
import Animated, { FadeInDown, ReduceMotion, ZoomIn } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import { addToList, createList, myLists, removeFromList } from '@/lib/readingLists';
import { readableError } from '@/lib/policy';
import { useColors, fonts as f } from '@/lib/theme';
import { NativeSheet } from '@/components/NativeSheet';
import { MotionPressable } from '@/components/Motion';
import { Button, type } from '@/components/ui';
import type { Collection } from '@/shared/webTypes';

/** Put a work into any of your reading lists, or start a new list with it. */
export function AddToList({ uid, workId, close }: { uid: string; workId: string; close: () => void }) {
  const c = useColors();
  const [lists, setLists] = useState<Collection[] | null>(null), [busy, setBusy] = useState<string | null>(null);
  const [name, setName] = useState(''), [isPublic, setPublic] = useState(false);
  useEffect(() => { let live = true; myLists(uid).then(l => { if (live) setLists(l); }).catch(() => { if (live) setLists([]); }); return () => { live = false; }; }, [uid]);
  const toggle = async (list: Collection) => {
    const has = list.workIds.includes(workId);
    setBusy(list.id);
    try {
      await (has ? removeFromList(list.id, workId) : addToList(list.id, workId));
      setLists(prev => prev?.map(l => l.id === list.id ? { ...l, workIds: has ? l.workIds.filter(w => w !== workId) : [...l.workIds, workId] } : l) ?? null);
    } catch (e) { Alert.alert('Couldn’t update that list', readableError(e)); }
    finally { setBusy(null); }
  };
  const create = async () => {
    setBusy('new');
    try {
      const id = await createList(uid, name, '', isPublic);
      await addToList(id, workId);
      setLists(prev => [{ id, uid, name: name.trim(), workIds: [workId], isPublic, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }, ...(prev ?? [])]);
      setName('');
    } catch (e) { Alert.alert('Couldn’t make that list', readableError(e)); }
    finally { setBusy(null); }
  };
  return <NativeSheet title="Add to a reading list" close={close}>
    <View style={{ gap: 10 }}>
      {lists === null ? <ActivityIndicator color={c.gold} /> : null}
      {lists?.map((list, i) => {
        const has = list.workIds.includes(workId);
        return <Animated.View key={list.id} entering={FadeInDown.delay(i * 40).reduceMotion(ReduceMotion.System)}>
          <MotionPressable accessibilityRole="checkbox" accessibilityState={{ checked: has, busy: busy === list.id }} onPress={() => { void toggle(list); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: has ? `${c.gold}1c` : c.surface, borderWidth: 1, borderColor: has ? c.gold : c.border }}>
            <Ionicons name={list.isPublic ? 'globe-outline' : 'lock-closed-outline'} size={16} color={c.muted} />
            <View style={{ flex: 1 }}><Text numberOfLines={1} style={{ fontFamily: f.semibold, color: c.text }}>{list.name}</Text><Text style={type.small}>{list.workIds.length} work{list.workIds.length === 1 ? '' : 's'}</Text></View>
            {busy === list.id ? <ActivityIndicator color={c.gold} /> : has ? <Animated.View entering={ZoomIn.springify()}><Ionicons name="checkmark-circle" size={22} color={c.gold} /></Animated.View> : <Ionicons name="add-circle-outline" size={22} color={c.dim} />}
          </MotionPressable>
        </Animated.View>;
      })}
      <View style={{ gap: 10, paddingTop: 8 }}>
        <Text style={[type.label, { color: c.gold }]}>NEW LIST</Text>
        <TextInput value={name} onChangeText={setName} maxLength={80} placeholder="Comfort reads, Villains I love…" placeholderTextColor={c.dim} accessibilityLabel="New list name" style={{ color: c.text, fontFamily: f.body, fontSize: 15, borderRadius: 14, borderWidth: 1, borderColor: c.border, padding: 13, backgroundColor: c.bg }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Text style={[type.body, { flex: 1 }]}>Anyone can see it</Text><Switch accessibilityLabel="Make this list public" value={isPublic} onValueChange={setPublic} trackColor={{ true: c.gold }} /></View>
        <Button title="Make the list and add this" loading={busy === 'new'} disabled={!name.trim()} onPress={() => { void create(); }} />
      </View>
    </View>
  </NativeSheet>;
}
