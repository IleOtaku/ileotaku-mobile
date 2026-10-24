import { useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSession } from '@/providers/Session';
import { useLoad } from '@/hooks/useLoad';
import { cancelAccountDeletion, deletionStatus, requestAccountDeletion } from '@/lib/accountDeletion';
import { readableError } from '@/lib/policy';
import { useColors } from '@/lib/theme';
import { Button, Field, Label, Notice, type } from '@/components/ui';
export default function DeleteAccount() {
  const { user } = useSession();
  return user ? <AccountDeletion key={user.uid} /> : <Notice title="Manage account deletion." detail="Sign in to confirm which account you want to remove." action="Sign in" onAction={() => router.push('/auth')} />;
}
function AccountDeletion() {
  const { user } = useSession(), c = useColors(), [confirmation, setConfirmation] = useState(''), [password, setPassword] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState(''), lock = useRef(false);
  const load = useLoad(deletionStatus, user?.uid || 'guest');
  const needsPassword = !user?.providerData.some(provider => provider.providerId === 'apple.com') && user?.providerData.some(provider => provider.providerId === 'password');
  async function submit(cancel = false) {
    if (lock.current || !user) return;
    lock.current = true; setBusy(true); setError('');
    try { if (cancel) await cancelAccountDeletion(); else await requestAccountDeletion(user.uid, password); setPassword(''); setConfirmation(''); await load.reload(); }
    catch (error) { setError(readableError(error)); }
    finally { lock.current = false; setBusy(false); }
  }
  const pending = load.data?.status === 'requested' || load.data?.status === 'processing';
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 24, gap: 22, paddingBottom: 70 }}><Label>YOUR ACCOUNT, YOUR CHOICE</Label><Text style={type.title}>{pending ? 'Your request is received.' : 'Request account deletion.'}</Text>
    {pending ? <><Text style={type.body}>Your account and associated content are scheduled for manual deletion by {load.data?.dueAt ? new Date(load.data.dueAt).toLocaleDateString() : '30 days after your request'}. We’ll confirm completion using the email on your account.</Text><Text style={type.small}>You can keep using the account until deletion is processed. Cancellation is available until processing begins.</Text>{load.data?.status === 'requested' && <Button secondary title="Cancel deletion request" loading={busy} onPress={() => { void submit(true); }} />}</> : <>
      <Text style={type.body}>This asks IleOtaku to permanently remove your account and associated profile, content, library, history and messages. Our team processes the request within 30 days and confirms completion by email.</Text><Text style={type.small}>Your account stays available until processing. Deletion cannot be undone once completed. Financial or legal records may be retained where required. Cancel any recurring subscription with its billing provider separately.</Text>
      <View style={{ backgroundColor: c.surface, borderRadius: 20, padding: 18, gap: 10 }}><Text style={type.heading}>{user?.displayName || 'Your account'}</Text><Text style={type.body}>{user?.email}</Text></View>
      <Field label="Type DELETE to confirm" value={confirmation} onChangeText={setConfirmation} autoCapitalize="characters" autoCorrect={false} editable={!busy} />
      {needsPassword && <Field label="Confirm your password" secureTextEntry value={password} onChangeText={setPassword} autoCapitalize="none" editable={!busy} />}
      <Button title={needsPassword ? 'Request permanent deletion' : 'Verify identity & request deletion'} disabled={confirmation !== 'DELETE' || (needsPassword && !password) || load.loading || !!load.error} loading={busy} onPress={() => { void submit(); }} />
    </>}
    {(error || load.error) && <Text accessibilityRole="alert" style={[type.body, { color: c.danger }]}>{error || load.error}</Text>}
    <Button secondary title="Refresh request status" disabled={busy} onPress={() => { void load.reload(); }} />
    <Button secondary title="Keep exploring" disabled={busy} onPress={() => router.back()} />
  </ScrollView>;
}
