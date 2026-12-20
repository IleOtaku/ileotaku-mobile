import { useState } from 'react';
import { Alert, FlatList, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useLoad } from '@/hooks/useLoad';
import { useSession } from '@/providers/Session';
import { api } from '@/lib/api';
import { getUserProfile } from '@/lib/people';
import { readableError } from '@/lib/policy';
import { useColors } from '@/lib/theme';
import { Busy, Button, Label, Notice, type } from '@/components/ui';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { MotionPressable } from '@/components/Motion';
import { requireDirectCommerce } from '@/lib/distribution';
interface Visitors { visitors: { visitorUid: string; visitedAt: string; isAnonymous: boolean; locked?: boolean }[]; weeklyCount: number; revealActive: boolean; locked?: boolean }
export default function ProfileVisitors() {
  const { user } = useSession(), c = useColors(), [busy, setBusy] = useState(false);
  const load = useLoad(async signal => {
    if (!user) return null;
    const result = await api<Visitors>('/api/profile/visitors', undefined, true, signal);
    const visitors = await Promise.all(result.visitors.map(async row => ({ ...row, profile: row.locked || row.visitorUid.startsWith('anonymous-') ? null : await getUserProfile(row.visitorUid).catch(() => null) })));
    return { ...result, visitors };
  }, user?.uid ?? 'guest');
  if (!user) return <Notice title="Your profile visitors" action="Sign in" onAction={() => router.push('/auth')} />;
  async function reveal() {
    if (busy) return;
    setBusy(true);
    try { requireDirectCommerce(); await api('/api/coins/store', { item: 'visitor_reveal' }); await load.reload(); }
    catch (e) { Alert.alert('Couldn’t reveal visitors', readableError(e)); } finally { setBusy(false); }
  }
  return <FlatList data={load.data?.visitors ?? []} keyExtractor={item => item.visitorUid} refreshing={load.loading} onRefresh={load.reload} contentContainerStyle={{ padding: 24, gap: 18 }} ListHeaderComponent={<View style={{ gap: 18 }}><Label>YOUR PEOPLE</Label><Text style={type.title}>Who stopped by?</Text><Text style={type.body}>{load.data?.weeklyCount ?? 0} visitors this week</Text>{load.data?.locked ? <View style={{ gap: 12, padding: 18, borderRadius: 18, backgroundColor: c.surface, borderWidth: 1, borderColor: c.gold + '55' }}><Text style={type.heading}>See who it was</Text><Text style={type.small}>Platinum shows the name behind every visit, plus Listen mode, 50 scheduled messages and more.</Text><Button title="See who with Platinum" onPress={() => router.push('/pricing')} /></View> : <Text style={type.small}>Anonymous visitors stay hidden unless the server grants a reveal. Your own anonymous visits setting is in Settings.</Text>}{!load.data?.locked && load.data?.visitors.some(row => !row.profile && row.isAnonymous) && !load.data.revealActive && <Button secondary title="Reveal 3 recent visitors · 10 coins" loading={busy} onPress={() => Alert.alert('Reveal recent visitors?', 'Spend 10 coins to reveal the three newest hidden visitors for 24 hours.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Spend 10 coins', onPress: () => { void reveal(); } }])} />}</View>} renderItem={({ item }) => <MotionPressable disabled={!item.profile} onPress={() => router.push({ pathname: '/creator/[uid]', params: { uid: item.visitorUid } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 18, backgroundColor: c.surface }}><ProfileAvatar name={item.profile?.displayName || '?'} uri={item.profile?.photoURL} size={44} /><View style={{ flex: 1, gap: 5 }}><Text style={type.heading}>{item.profile?.displayName || (item.locked ? 'A reader viewed your profile' : 'Someone viewed your profile')}</Text><Text style={type.small}>{new Date(item.visitedAt).toLocaleString()}</Text></View></MotionPressable>} ListEmptyComponent={load.loading ? <Busy /> : <Notice title={load.error ? 'Visitors couldn’t load.' : 'Your next visitor is on their way.'} detail={load.error} action={load.error ? 'Try again' : undefined} onAction={load.reload} />} />;
}
