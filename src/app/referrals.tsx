import { useRef, useState } from 'react';
import { Alert, ScrollView, Share, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSession } from '@/providers/Session';
import { useLoad } from '@/hooks/useLoad';
import { api } from '@/lib/api';
import { readableError } from '@/lib/policy';
import { Busy, Button, Field, Label, Notice, type } from '@/components/ui';
export default function Referrals() {
  const { user, profile } = useSession(), [code, setCode] = useState(''), [busy, setBusy] = useState(false), lock = useRef(false);
  const load = useLoad(() => user ? api<{ code: string }>('/api/referrals/code', {}) : Promise.resolve(null), user?.uid ?? 'guest');
  if (!user) return <Notice title="Invite your people" action="Sign in" onAction={() => router.push('/auth')} />;
  async function redeem() {
    if (lock.current || !/^[A-Za-z0-9_-]{3,40}$/.test(code.trim())) return;
    lock.current = true; setBusy(true);
    try { const result = await api<{ success: boolean; alreadyApplied?: boolean }>('/api/apply-referral', { referralCode: code.trim() }); if (!result.success) throw Error('The referral could not be applied.'); Alert.alert(result.alreadyApplied ? 'Referral already applied' : 'Referral applied', 'Your account balance updates automatically.'); setCode(''); }
    catch (e) { Alert.alert('Couldn’t apply referral', readableError(e)); } finally { lock.current = false; setBusy(false); }
  }
  return <ScrollView contentContainerStyle={{ padding: 24, gap: 22 }}><Label>BRING YOUR PEOPLE</Label><Text style={type.title}>Good stories travel.</Text><Text style={type.body}>Share your invite link. Eligible new readers receive 10 coins, and you earn 30 coins when they redeem it.</Text>{load.loading ? <Busy /> : load.error ? <Notice title="Your code couldn’t load" detail={load.error} action="Retry" onAction={load.reload} /> : load.data && <View style={{ gap: 12 }}><Text selectable style={type.heading}>{load.data.code}</Text><Button title="Share invite link" onPress={() => { void Share.share({ message: `Join me on IleOtaku: https://www.ileotaku.com/join?ref=${encodeURIComponent(load.data!.code)}` }).catch(e => Alert.alert('Couldn’t share', readableError(e))); }} /></View>}<Text style={type.body}>{profile?.referralStats?.referred?.length ?? 0} readers invited · {profile?.referralStats?.totalCoins ?? 0} coins earned</Text>{!profile?.referredBy && <><Text style={type.small}>Joined in the last 7 days? Enter a friend’s code. Each account can redeem one referral.</Text><Field label="Friend’s referral code" autoCapitalize="characters" value={code} onChangeText={setCode} maxLength={40} /><Button title="Apply code" loading={busy} disabled={!/^[A-Za-z0-9_-]{3,40}$/.test(code.trim())} onPress={() => { void redeem(); }} /></>}</ScrollView>;
}
