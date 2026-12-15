import { ProfilePosts } from '@/components/discovery/ProfilePosts';
import { LinearGradient } from 'expo-linear-gradient';
import { subscribeGiftStats, type GiftStats } from '@/lib/gifts';
import { gifterLevel } from '@/shared/gifts';
import { Snowfall } from '@/components/season/Season';
import { obaActiveNow } from '@/shared/oba';
import { MembershipBadge } from '@/components/flair/MembershipBadge';
import { FlairName } from '@/components/flair/FlairName';
import { ProfileCover } from '@/components/ProfileCover';
import { ProfileMediaEditor } from '@/components/ProfileMediaEditor';
import { hasPlatinum } from '@/lib/accountPreferences';
import { MotionPressable } from '@/components/Motion';
import { VerificationBadge } from '@/components/VerificationBadge';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, Share, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { doc, updateDoc } from 'firebase/firestore';
import Ionicons from '@expo/vector-icons/Ionicons';
import { firebase } from '@/lib/firebase';
import { claimHandle } from '@/lib/auth';
import { useSession } from '@/providers/Session';
import { readableError } from '@/lib/policy';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { Busy, Button, Field, IconButton, Label, Notice, type } from '@/components/ui';
import { useColors, fonts as f } from '@/lib/theme';
import { api } from '@/lib/api';
export default function Profile() {
  const c = useColors();
  const { user, profile, loading, error, retry } = useSession(), oba = obaActiveNow(profile);
  const [editing, setEditing] = useState(false);
  if (loading) return <Busy />;
  if (error) return <Notice title="Your profile couldn’t load." detail={error} action="Try again" onAction={retry} />;
  if (!user || !profile) return <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: c.bg }}><Notice title="Every story starts somewhere." detail="Sign in with your existing IleOtaku account, or join the community." action="Step inside" onAction={() => router.push('/auth')} /></SafeAreaView>;
  const creator = !!(profile.isCreator || profile.isPublisher || profile.isAdmin) && !profile.creatorAccessRevoked;
  const platinum = hasPlatinum(profile);
  const share = () => { void Share.share({ message: `${profile.displayName} on ÍléOtaku: https://ileotaku.com/profile/${user.uid}` }).catch(() => {}); };
  return <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: c.bg }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 6, gap: 6 }}>
      <Text numberOfLines={1} style={{ flex: 1, fontFamily: f.title, fontSize: 17, color: c.text }}>{profile.handle ? `@${profile.handle}` : 'Your profile'}</Text>
      <IconButton name="share-social-outline" label="Share your profile" onPress={share} />
      <View><IconButton name="menu" label="Menu: studio, membership, settings and help" onPress={() => router.push('/menu')} />{profile.isAdmin && <View style={{ position: 'absolute', top: 8, right: 8, width: 8, height: 8, borderRadius: 4, backgroundColor: '#8fc1e3' }} />}</View>
    </View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, gap: 20, paddingBottom: 40 }}>
      <ProfileCover profile={profile} />
      <View style={{ alignItems: 'center', gap: 8, marginTop: -54 }}>
        <View style={{ padding: 4, borderRadius: 34, backgroundColor: c.bg }}><ProfileAvatar uid={user.uid} name={profile.displayName} uri={profile.photoURL} size={88} radius={30} /></View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, maxWidth: '90%' }}><FlairName uid={user.uid} style={[type.heading, { fontSize: 22, flexShrink: 1, textAlign: 'center' }]}>{profile.displayName}</FlairName><VerificationBadge user={profile} size={19} /></View>
        <MembershipBadge profile={profile} compact />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'center' }}>
        {[{ label: 'Following', value: profile.following?.length ?? 0, kind: 'following' }, { label: 'Followers', value: profile.followers?.length ?? 0, kind: 'followers' }, { label: 'Saved', value: profile.readingList?.length ?? 0 }].map((stat, index) => <MotionPressable key={stat.label} accessibilityLabel={`${stat.value} ${stat.label}`} onPress={() => stat.kind ? router.push({ pathname: '/people/[uid]', params: { uid: profile.uid, kind: stat.kind } }) : router.push('/(tabs)/library')} style={{ flex: 1, maxWidth: 120, alignItems: 'center', gap: 2, borderLeftWidth: index ? 1 : 0, borderColor: c.border }}><Text style={{ fontFamily: f.title, fontSize: 19, color: c.text }}>{stat.value.toLocaleString()}</Text><Text style={type.small}>{stat.label}</Text></MotionPressable>)}
      </View>
      {profile.antiCheatHold ? <View accessibilityRole="alert" style={{ gap: 6, padding: 16, borderRadius: 18, borderWidth: 1, borderColor: c.danger, backgroundColor: `${c.danger}14` }}><Label>ACCOUNT ON HOLD FOR REVIEW</Label><Text style={type.body}>We noticed something unusual and paused purchases, gifts and payouts while a person reviews it. If it was a mistake, your account goes back to normal and nothing is lost.</Text></View> : null}
      {editing || !profile.handle ? <ProfileEditor onDone={() => setEditing(false)} /> : <>
        {profile.bio ? <Text style={[type.body, { textAlign: 'center' }]}>{profile.bio}</Text> : <MotionPressable onPress={() => setEditing(true)}><Text style={[type.small, { textAlign: 'center', color: c.dim }]}>+ Add a bio so people know your story</Text></MotionPressable>}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button secondary title="Edit profile" onPress={() => setEditing(true)} style={{ flex: 1 }} />
          {creator ? <Button secondary title="Studio" onPress={() => router.push('/creator-studio')} style={{ flex: 1 }} /> : <Button secondary title="Share" onPress={share} style={{ flex: 1 }} />}
        </View>
      </>}
      <MotionPressable accessibilityRole="button" onPress={() => router.push(oba ? '/flair' : '/pricing')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, backgroundColor: c.surface, borderWidth: 1, borderColor: oba ? '#d4a84366' : c.border }}>
        <Ionicons name={platinum ? 'diamond' : 'diamond-outline'} size={22} color="#bdb1e8" />
        <View style={{ flex: 1 }}><Text style={{ fontFamily: f.semibold, fontSize: 13, color: c.text }}>{oba ? 'Oba member' : platinum ? 'Platinum member' : 'Go Platinum'}</Text><Text numberOfLines={1} style={type.small}>{platinum && profile.platinumTagline ? profile.platinumTagline : `${(profile.coins || 0).toLocaleString()} coins${platinum ? '' : ' · credits, no ads, flair'}`}</Text></View>
        <Ionicons name="chevron-forward" size={16} color={c.dim} />
      </MotionPressable>
      <GiftSummary uid={user.uid} />
      <ProfilePosts uid={user.uid} pinned={profile?.pinnedPosts} />
    </ScrollView>
    <Snowfall count={8} />
  </SafeAreaView>;
}

function ProfileEditor({ onDone }: { onDone: () => void }) {
  const { user, profile } = useSession();
  const [name, setName] = useState(profile?.displayName ?? ''), [handle, setHandle] = useState(profile?.handle ?? ''), [bio, setBio] = useState(profile?.bio ?? ''), [busy, setBusy] = useState(false);
  async function save() {
    if (!user || !profile) return;
    if (name.trim().length < 2) { Alert.alert('Add your name', 'Use at least two characters.'); return; }
    setBusy(true);
    try {
      await claimHandle(user.uid, handle, profile.handle);
      await updateDoc(doc(firebase().db, 'users', user.uid), { displayName: name.trim(), displayNameLower: name.trim().toLowerCase(), bio: bio.trim(), updatedAt: new Date().toISOString() });
      void api('/api/profile/propagate', {}).catch(() => {});
      onDone();
    } catch (error) { Alert.alert('Couldn’t save your profile', readableError(error)); }
    finally { setBusy(false); }
  }
  return <View style={{ gap: 16 }}><ProfileMediaEditor /><Field label="Display name" value={name} onChangeText={setName} maxLength={80} editable={!busy} /><Field label="Username" value={handle} onChangeText={setHandle} maxLength={20} autoCapitalize="none" autoCorrect={false} editable={!busy} /><Field label="Your bio" value={bio} onChangeText={setBio} multiline maxLength={500} editable={!busy} /><Button title="Save profile" onPress={() => { void save(); }} loading={busy} />{profile?.handle && <Button secondary title="Cancel" disabled={busy} onPress={onDone} />}</View>;
}

function GiftSummary({ uid }: { uid: string }) {
  const c = useColors();
  const [stats, setStats] = useState<GiftStats | null>(null);
  useEffect(() => subscribeGiftStats(uid, setStats), [uid]);
  if (!stats || (!stats.receivedCount && !stats.sentCount)) return null;
  const level = gifterLevel(stats.sentCoins);
  return <LinearGradient colors={['#3a2a0c', c.surface]} style={{ borderRadius: 22, padding: 20, gap: 14, borderWidth: 1, borderColor: c.border }}>
    <Label>YOUR GIFTS</Label>
    <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
      <View style={{ alignItems: 'center', gap: 4 }}><Text style={type.heading}>{(stats.receivedCount ?? 0).toLocaleString()}</Text><Text style={type.small}>Received</Text></View>
      <View style={{ alignItems: 'center', gap: 4 }}><Text style={type.heading}>{(stats.sentCount ?? 0).toLocaleString()}</Text><Text style={type.small}>Sent</Text></View>
      <View style={{ alignItems: 'center', gap: 4 }}><Text style={type.heading}>{level.level ? `Lv ${level.level}` : '—'}</Text><Text style={type.small}>{level.title || 'Gifter level'}</Text></View>
    </View>
    {level.next !== null && <View style={{ gap: 6 }}><View style={{ height: 6, borderRadius: 3, backgroundColor: c.border, overflow: 'hidden' }}><View style={{ height: 6, width: `${Math.min(100, ((stats.sentCoins ?? 0) / level.next) * 100)}%`, backgroundColor: c.gold }} /></View><Text style={type.small}>{(level.next - (stats.sentCoins ?? 0)).toLocaleString()} coins of gifts to the next level</Text></View>}
  </LinearGradient>;
}
