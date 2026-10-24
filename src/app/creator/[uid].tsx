import { TipCreator } from '@/components/TipCreator';
import { ProfileCover } from '@/components/ProfileCover';
import { api } from '@/lib/api';
import { hasPlatinum } from '@/lib/accountPreferences';
import { ReportContent } from '@/components/ReportContent';
import { startConversation } from '@/lib/messages';
import { VerificationBadge } from '@/components/VerificationBadge';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSession } from '@/providers/Session';
import { useLoad } from '@/hooks/useLoad';
import { blockCreator, creatorProfile, followCreator } from '@/lib/social';
import { Button, Busy, Label, Notice, type, WorkCard } from '@/components/ui';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { publicCollections } from '@/lib/collections';
import { Reveal, MotionPressable } from '@/components/Motion';
import { useColors } from '@/lib/theme';
import { readableError } from '@/lib/policy';
import { publishedByCreator } from '@/lib/data';
import { useExperience } from '@/providers/Experience';
export default function Creator() {
  const c = useColors();

  const { uid } = useLocalSearchParams<{ uid: string }>(), { user, profile } = useSession(), { haptic } = useExperience();
  const [busy, setBusy] = useState(false);
  const load = useLoad(async () => { const result = await creatorProfile(uid, user?.uid); const [works, collections] = result.profile ? await Promise.all([publishedByCreator(uid, profile?.isAdult), publicCollections(uid)]) : [[], []]; return { ...result, works, collections }; }, `${uid}:${user?.uid ?? 'guest'}:${profile?.following?.includes(uid)}:${profile?.isAdult}`);
  const creator = load.data?.profile, following = profile?.following?.includes(uid) ?? false;
  useEffect(() => { if (user && creator && !load.data?.blocked && user.uid !== uid) void api('/api/profile/visitors', { profileUid: uid }).catch(() => {}); }, [user, uid, creator, load.data?.blocked]);
  async function follow() {
    if (!user) { router.push('/auth'); return; }
    setBusy(true);
    try { await followCreator(user.uid, uid, following); haptic('success'); } catch (e) { Alert.alert('Couldn’t update this follow', readableError(e)); } finally { setBusy(false); }
  }
  function block() {
    if (!user) return;
    Alert.alert(`Block ${creator?.displayName ?? 'this account'}?`, 'Their posts and comments will be hidden for your account. Manage blocked accounts in app preferences.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Block account', style: 'destructive', onPress: () => { setBusy(true); void blockCreator(user.uid, uid).then(() => { router.replace('/(tabs)/feed'); }).catch(e => Alert.alert('Couldn’t block this account', readableError(e))).finally(() => setBusy(false)); } }]);
  }
  if (load.loading) return <Busy />;
  if (load.error) return <Notice title="This profile couldn’t open." detail={load.error} action="Try again" onAction={load.reload} />;
  if (!creator || load.data?.blocked) return <Notice title="This profile isn’t available." detail="Return to the feed to discover more people." />;
  return <ScrollView contentContainerStyle={{ padding: 28, gap: 26, paddingBottom: 60 }}><ProfileCover profile={creator} /><Reveal><View style={{ alignItems: 'center', gap: 15, paddingVertical: 20 }}><View style={{ padding: 6, borderWidth: 1, borderColor: c.gold, borderRadius: 40 }}><ProfileAvatar uid={uid} name={creator.displayName} uri={creator.photoURL} size={100} radius={32} /></View><Label>MEET YOUR PEOPLE</Label><View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Text style={[type.title, { textAlign: 'center' }]}>{creator.displayName}</Text><VerificationBadge user={creator} size={22} /></View>{creator.handle && <Text style={type.small}>@{creator.handle}</Text>}{hasPlatinum(creator) && creator.platinumTagline && <Text style={type.body}>{creator.platinumTagline}</Text>}<Text style={[type.body, { textAlign: 'center' }]}>{creator.bio || 'A fellow explorer of stories and imagination.'}</Text></View></Reveal><View style={{ flexDirection: 'row', justifyContent: 'center', gap: 42, backgroundColor: c.surface, padding: 22, borderWidth: 1, borderColor: c.border, borderRadius: 22 }}><MotionPressable accessibilityLabel="Browse followers" onPress={() => router.push({ pathname: '/people/[uid]', params: { uid, kind: 'followers' } })} style={{ alignItems: 'center', gap: 5, minHeight: 44 }}><Text style={type.heading}>{creator.followers?.length ?? 0}</Text><Text style={type.small}>Followers</Text></MotionPressable><MotionPressable accessibilityLabel="Browse following" onPress={() => router.push({ pathname: '/people/[uid]', params: { uid, kind: 'following' } })} style={{ alignItems: 'center', gap: 5, minHeight: 44 }}><Text style={type.heading}>{creator.following?.length ?? 0}</Text><Text style={type.small}>Following</Text></MotionPressable></View>{uid !== user?.uid ? <><Button title={following ? 'Following ✓' : 'Follow this creator'} secondary={following} loading={busy} onPress={() => { void follow(); }} /><TipCreator uid={uid} name={creator.displayName} /><Button secondary title="Send a message" disabled={busy} onPress={() => { if (!user) { router.push('/auth'); return; } setBusy(true); void startConversation(user.uid, uid).then(id => router.push({ pathname: '/chat/[id]', params: { id } })).catch(error => Alert.alert('Couldn’t open chat', readableError(error))).finally(() => setBusy(false)); }} />{user && <><Button secondary title="Block account" disabled={busy} onPress={block} /><ReportContent targetType="user" targetId={uid} targetUserId={uid} title="Report account" /></>}</> : <Button title="Your profile" onPress={() => router.push('/(tabs)/profile')} />}{(load.data?.works.length ?? 0) > 0 && <View style={{ gap: 16 }}><Text style={type.heading}>Worlds they created</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 16 }}>{load.data?.works.map(work => <WorkCard key={work.id} work={work} width={145} />)}</ScrollView></View>}<View style={{ gap: 14 }}>{!!load.data?.collections.length && <Text style={type.heading}>Their public shelves</Text>}{load.data?.collections.map(shelf => <MotionPressable key={shelf.id} onPress={() => router.push({ pathname: '/collection/[id]', params: { id: shelf.id } })} style={{ padding: 18, borderRadius: 18, backgroundColor: c.surface, gap: 8 }}><Text style={type.heading}>{shelf.name}</Text><Text style={type.small}>{shelf.workIds.length} titles{ shelf.description ? ` · ${shelf.description}` : '' }</Text></MotionPressable>)}</View><Text style={[type.small, { textAlign: 'center' }]}>Follow a creator, then visit Following in your feed.</Text></ScrollView>;
}
