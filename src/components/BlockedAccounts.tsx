import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useSession } from '@/providers/Session';
import { useOwnBlocks } from '@/hooks/useOwnBlocks';
import { useLoad } from '@/hooks/useLoad';
import { blockedProfiles, unblockCreator } from '@/lib/social';
import { readableError } from '@/lib/policy';
import { useColors, fonts as f } from '@/lib/theme';
import { Avatar } from './Avatar';
import { Button, Busy, Label, type } from './ui';
export function BlockedAccounts() {
  const c = useColors();

  const { user } = useSession(), blocks = useOwnBlocks(user?.uid);
  const [expanded, setExpanded] = useState(false), [take, setTake] = useState(20), [busy, setBusy] = useState('');
  const ids = [...blocks.ids].sort().slice(0, take);
  const load = useLoad(() => user && expanded && ids.length ? blockedProfiles(ids) : Promise.resolve([]), `${user?.uid ?? 'guest'}:${expanded}:${ids.join(',')}`);
  function unblock(uid: string, name: string) {
    if (!user || busy) return;
    Alert.alert(`Unblock ${name}?`, 'Remove this account from your blocked list?', [{ text: 'Keep blocked', style: 'cancel' }, { text: 'Unblock', onPress: () => { setBusy(uid); void unblockCreator(user.uid, uid).catch(error => Alert.alert('Couldn’t unblock account', readableError(error))).finally(() => setBusy('')); } }]);
  }
  if (!user) return null;
  return <View style={{ gap: 16 }}><Label>YOUR SPACE, YOUR PEOPLE</Label><Button secondary title={expanded ? 'Hide blocked accounts' : `Blocked accounts (${blocks.ids.size})`} onPress={() => setExpanded(!expanded)} />{expanded && <>{blocks.error ? <><Text accessibilityRole="alert" style={type.small}>{blocks.error}</Text><Button secondary title="Retry blocked accounts" onPress={blocks.retry} /></> : load.loading ? <Busy /> : load.error ? <><Text accessibilityRole="alert" style={type.small}>{load.error}</Text><Button secondary title="Retry account names" onPress={() => { void load.reload(); }} /></> : !blocks.ids.size ? <Text style={type.body}>Your blocked list is empty.</Text> : (load.data ?? []).map(account => <View key={account.uid} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 10 }}><Avatar name={account.displayName} uri={account.photoURL} size={40} /><View style={{ flex: 1, gap: 4 }}><Text style={{ fontFamily: f.semibold, color: c.text, fontSize: 12 }} numberOfLines={1}>{account.displayName}</Text>{account.handle ? <Text style={type.small}>@{account.handle}</Text> : null}</View><Button secondary title="Unblock" loading={busy === account.uid} disabled={!!busy} onPress={() => unblock(account.uid, account.displayName)} /></View>)}{!blocks.error && blocks.ids.size > take && <Button secondary title="More blocked accounts" onPress={() => setTake(value => value + 20)} />}</>}</View>;
}
