import { useRef, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSession } from '@/providers/Session';
import { firebase } from '@/lib/firebase';
import { api } from '@/lib/api';
import { requireDirectCommerce, storeDistribution } from '@/lib/distribution';
import { readableError } from '@/lib/policy';
import { NativeSheet } from './NativeSheet';
import { Button, Field, type } from './ui';
export function TipCreator({ uid, name, workId, postId }: { uid: string; name: string; workId?: string; postId?: string }) {
  const { user, profile } = useSession(), [open, setOpen] = useState(false), [amount, setAmount] = useState('10'), [busy, setBusy] = useState(false), lock = useRef(false);
  if (storeDistribution || user?.uid === uid) return null;
  const coins = Number(amount), valid = Number.isInteger(coins) && coins > 0 && coins <= (profile?.coins ?? 0);
  async function send() {
    if (!user || !valid || lock.current) return;
    lock.current = true; setBusy(true);
    try {
      requireDirectCommerce();
      if (firebase().auth.currentUser?.uid !== user.uid) throw Error('Your account changed.');
      const result = await api<{ success: boolean; message?: string }>('/api/tip-creator', { idToken: await user.getIdToken(), toCreatorId: uid, coins, ...(workId ? { mangaId: workId } : {}), ...(postId ? { postId } : {}) });
      if (!result.success) throw Error(result.message || 'The tip was not confirmed.');
      setOpen(false); Alert.alert('Tip sent', `${coins} coins sent to support ${name}.`);
    } catch (e) { Alert.alert('Tip could not be confirmed', `${readableError(e)} Check your balance before trying again.`); }
    finally { lock.current = false; setBusy(false); }
  }
  return <><Button secondary title={`Support ${name}`} onPress={() => user ? setOpen(true) : router.push('/auth')} />{open && <NativeSheet title="Support this creator" close={() => { if (!busy) setOpen(false); }}><Text style={type.body}>{name} · Your balance: {profile?.coins ?? 0} coins</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{[5, 10, 25, 50, 100].map(value => <Button key={value} title={String(value)} secondary={coins !== value} disabled={busy} onPress={() => setAmount(String(value))} />)}</View><Field label="Coin amount" keyboardType="number-pad" value={amount} onChangeText={setAmount} editable={!busy} /><Button title={`Send ${Number.isFinite(coins) ? coins : 0} coins`} disabled={!valid} loading={busy} onPress={() => { void send(); }} />{!valid && <Text style={type.small}>Choose a whole number within your coin balance.</Text>}</NativeSheet>}</>;
}
