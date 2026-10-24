import { useRef, useState } from 'react';
import { Alert, Switch, Text, View } from 'react-native';
import { useSession } from '@/providers/Session';
import { changeCollection, collectionDetails, createCollection } from '@/lib/collections';
import { readableError } from '@/lib/policy';
import type { Collection } from '@/shared/webTypes';
import { NativeSheet } from './NativeSheet';
import { Button, Field, type } from './ui';

export function CollectionEditor({ value, close, saved }: { value?: Collection; close: () => void; saved: (id: string) => void }) {
  const { user } = useSession(), [name, setName] = useState(value?.name || ''), [description, setDescription] = useState(value?.description || ''), [isPublic, setPublic] = useState(value?.isPublic ?? false), [busy, setBusy] = useState(false);
  const lock = useRef(false);
  async function save() {
    if (!user || lock.current) return;
    lock.current = true; setBusy(true);
    try {
      const details = collectionDetails(name, description, isPublic);
      const id = value ? (await changeCollection(user.uid, value.id, () => details), value.id) : await createCollection(user.uid, name, description, isPublic);
      saved(id);
    } catch (error) { Alert.alert('Couldn’t save collection', readableError(error)); }
    finally { lock.current = false; setBusy(false); }
  }
  return <NativeSheet title={value ? 'Shape your collection' : 'A shelf of your own'} close={busy ? () => {} : close}>
    <Field label="Collection name" value={name} onChangeText={setName} maxLength={80} editable={!busy} placeholder="Worlds to get lost in" />
    <Field label="Description" value={description} onChangeText={setDescription} maxLength={300} multiline editable={!busy} />
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}><Text style={[type.body, { flex: 1 }]}>Public collection</Text><Switch accessibilityLabel="Public collection" value={isPublic} onValueChange={setPublic} disabled={busy} /></View>
    <Text style={type.small}>{isPublic ? 'Anyone with the link can see and follow this list.' : 'Only you can see this list. You can share it by making it public later.'}</Text>
    <Button title="Save collection" onPress={() => { void save(); }} loading={busy} disabled={!name.trim()} />
  </NativeSheet>;
}
