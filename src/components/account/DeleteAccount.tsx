import { useEffect, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { cancelDeletion, deletionStatus, requestDeletion, verificationMethod, type DeletionStatus } from '@/lib/accountDeletion';
import { readableError } from '@/lib/policy';
import { useSession } from '@/providers/Session';
import { useExperience } from '@/providers/Experience';
import { useColors, fonts as f } from '@/lib/theme';
import { Button, Field, Label, type } from '../ui';

const day = (iso?: string) => iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : '';

/**
 * Account deletion, as Google Play requires: proves it's really you, files a request that staff
 * complete within 30 days, and can be cancelled until work on it starts.
 */
export function DeleteAccount() {
  const c = useColors(), { user } = useSession(), { haptic } = useExperience();
  const [status, setStatus] = useState<DeletionStatus | null>(null), [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(''), [password, setPassword] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const uid = user?.uid;
  useEffect(() => {
    if (!uid) return;
    let live = true;
    deletionStatus().then(s => { if (live) setStatus(s); }).catch(() => { if (live) setStatus({ status: 'none' }); });
    return () => { live = false; };
  }, [uid]);
  if (!uid || !status) return null;
  const method = verificationMethod();
  const pending = status.status === 'requested' || status.status === 'processing';
  async function submit() {
    setBusy(true); setError('');
    try {
      const result = await requestDeletion(method === 'password' ? password : undefined);
      if (result === 'cancelled') return;
      haptic('success'); setStatus(result); setOpen(false); setConfirm(''); setPassword('');
    } catch (e) { setError(readableError(e)); } finally { setBusy(false); }
  }
  function cancel() {
    Alert.alert('Keep your account?', 'We’ll stop the deletion and everything stays as it is.', [{ text: 'Not now', style: 'cancel' }, { text: 'Keep my account', onPress: () => {
      setBusy(true);
      void cancelDeletion().then(s => { haptic('success'); setStatus(s); }).catch(e => Alert.alert('Couldn’t cancel', readableError(e))).finally(() => setBusy(false));
    } }]);
  }
  return <View style={{ padding: 20, gap: 14, borderRadius: 22, backgroundColor: c.surface, borderWidth: 1, borderColor: `${c.danger}55` }}>
    <Label>DELETE ACCOUNT</Label>
    {pending ? <>
      <Text style={[type.body, { color: c.text }]}>Your account is scheduled for permanent deletion{status.dueAt ? ` by ${day(status.dueAt)}` : ''}.</Text>
      <Text style={type.small}>Your profile, posts, messages, library and coins will be erased. {status.status === 'processing' ? 'Work on it has started, so contact support if you’ve changed your mind.' : 'Changed your mind? You can cancel until we start.'}</Text>
      {status.status === 'requested' && <Button secondary title="Keep my account" loading={busy} onPress={cancel} />}
    </> : !open ? <>
      <Text style={type.small}>Permanently erase your account and everything in it. Unspent coins and active memberships are lost and can’t be refunded.</Text>
      <Button secondary title="Delete my account…" onPress={() => { haptic(); setOpen(true); }} />
    </> : <>
      <Text style={[type.body, { color: c.text }]}>This can’t be undone after 30 days.</Text>
      <Text style={type.small}>We’ll erase your profile, posts, comments, messages, library, coins and memberships. Creator earnings already paid out aren’t affected.</Text>
      {method === 'password' && <Field label="Your password" secureTextEntry autoComplete="current-password" value={password} onChangeText={setPassword} />}
      {method === 'google' && <Text style={type.small}>You’ll pick your Google account again to confirm it’s you.</Text>}
      {method === 'unsupported' && <Text style={[type.small, { color: c.danger }]}>This account signs in a way the app can’t check. Request deletion at ileotaku.com/settings instead.</Text>}
      <Field label="Type DELETE to confirm" autoCapitalize="characters" autoCorrect={false} value={confirm} onChangeText={setConfirm} />
      {!!error && <Text accessibilityRole="alert" style={[type.small, { color: c.danger }]}>{error}</Text>}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button style={{ flex: 1 }} secondary title="Cancel" disabled={busy} onPress={() => { setOpen(false); setError(''); }} />
        <Button style={{ flex: 1 }} title="Delete" loading={busy} disabled={confirm.trim() !== 'DELETE' || method === 'unsupported' || (method === 'password' && !password)} onPress={() => { void submit(); }} />
      </View>
      <Text style={[type.small, { fontFamily: f.body }]}>You can keep using IleOtaku until the deletion is carried out.</Text>
    </>}
  </View>;
}
