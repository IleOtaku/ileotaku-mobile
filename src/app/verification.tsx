import { useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { sendEmailVerification } from 'firebase/auth';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSession } from '@/providers/Session';
import { useLoad } from '@/hooks/useLoad';
import { api } from '@/lib/api';
import { readableError } from '@/lib/policy';
import { Button, Field, Label, Notice, type } from '@/components/ui';
import { useColors } from '@/lib/theme';
interface Eligibility { eligible: boolean; checks: { id: string; label: string; detail?: string; met: boolean }[]; retryAt?: string }
export default function Verification() {
  const c = useColors();

  const { user, profile } = useSession();
  const [reason, setReason] = useState(''), [links, setLinks] = useState(''), [busy, setBusy] = useState(false);
  const load = useLoad(() => api<Eligibility>('/api/verification/application'), user?.uid ?? 'guest');
  if (!user) return <Notice title="Your creator journey starts here." action="Sign in" onAction={() => router.push('/auth')} />;
  if (profile?.isVerified && ['creator', 'publisher'].includes(profile.verifiedType ?? '')) return <Notice title="You’re verified." detail="Your creator badge is free, permanent, and shared with the website." />;
  async function submit() {
    setBusy(true);
    try { await api('/api/verification/application', { reason, links: links.split('\n').map(l => l.trim()).filter(Boolean), category: 'Content Creator' }); Alert.alert('Application received', 'An administrator will review your original work.'); await load.reload(); }
    catch (e) { Alert.alert('Couldn’t submit your application', readableError(e)); } finally { setBusy(false); }
  }
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 24, gap: 22, paddingBottom: 50 }}><Label>LET YOUR WORK SPEAK</Label><Text style={type.title}>Build something{ '\n' }worth recognising.</Text><Text style={type.body}>Creator verification is free. Meet the checklist and share your original work for a human review.</Text>{load.data?.checks.map(check => <View key={check.id} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', backgroundColor: c.surface, borderRadius: 15, padding: 16 }}><Ionicons name={check.met ? 'checkmark-circle' : 'ellipse-outline'} size={21} color={check.met ? c.green : c.dim} /><View style={{ flex: 1, gap: 5 }}><Text style={[type.body, { color: c.text }]}>{check.label}</Text>{check.detail && <Text style={type.small}>{check.detail}</Text>}</View></View>)}{load.error ? <Text accessibilityRole="alert" style={[type.body, { color: c.danger }]}>{load.error}</Text> : null}
    <Button secondary title="Check requirements again" loading={load.loading} onPress={() => { void user.reload().then(load.reload).catch(e => Alert.alert('Couldn’t refresh', readableError(e))); }} />{!user.emailVerified && <Button secondary title="Send email verification" onPress={() => { void sendEmailVerification(user).then(() => Alert.alert('Check your email', 'Open the verification link, then check requirements again.')).catch(e => Alert.alert('Couldn’t send verification', readableError(e))); }} />}
    {load.data?.eligible && <><Field label="Tell us about your original work" value={reason} onChangeText={setReason} multiline maxLength={1500} placeholder="50–1,500 characters" /><Field label="Portfolio links (one per line, up to 3)" value={links} onChangeText={setLinks} multiline autoCapitalize="none" autoCorrect={false} placeholder="https://…" /><Button title="Apply for verification" loading={busy} disabled={reason.trim().length < 50 || !links.trim()} onPress={() => { void submit(); }} /></>}
  </ScrollView>;
}
