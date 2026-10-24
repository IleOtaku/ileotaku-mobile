import { ProfileCover } from '@/components/ProfileCover';
import { ProfileMediaEditor } from '@/components/ProfileMediaEditor';
import { hasPlatinum } from '@/lib/accountPreferences';
import { MotionPressable } from '@/components/Motion';
import { VerificationBadge } from '@/components/VerificationBadge';
import { useState } from 'react';
import { Alert, DeviceEventEmitter, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { signOut } from 'firebase/auth';
import { doc, updateDoc } from 'firebase/firestore';
import Ionicons from '@expo/vector-icons/Ionicons';
import { firebase } from '@/lib/firebase';
import { claimHandle } from '@/lib/auth';
import { continueWithGoogle, googleSignInAvailable } from '@/lib/googleAuth';
import { GoogleButton } from '@/components/GoogleButton';
import { BrandMark } from '@/components/BrandMark';
import { useSession } from '@/providers/Session';
import { readableError } from '@/lib/policy';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { Busy, Button, Field, Label, Notice, type } from '@/components/ui';
import { TOUR_EVENT } from '@/components/Onboarding';
import { useColors, fonts as f } from '@/lib/theme';
import { api } from '@/lib/api';
export default function Profile() {
  const c = useColors();

  const { user, profile, loading, error, retry } = useSession();
  const [editing, setEditing] = useState(false), [saving, setSaving] = useState(false);
  async function activate() {
    setSaving(true);
    try { await api('/api/creator/account', {}); Alert.alert('Creator account active', 'Your native writing studio is ready. Start a story, draft a chapter or apply for creator verification.'); }
    catch (e) { Alert.alert('Couldn’t activate creator access', readableError(e)); } finally { setSaving(false); }
  }
  if (loading) return <Busy />;
  if (error) return <Notice title="Your profile couldn’t load." detail={error} action="Try again" onAction={retry} />;
  if (!user || !profile) return <Notice title="Every story starts somewhere." detail="Sign in with your existing IleOtaku account, or join the community." action="Step inside" onAction={() => router.push('/auth')} />;
  return <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: c.bg }}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 24, gap: 24, paddingBottom: 130 }}><ProfileCover profile={profile} /><View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}><ProfileAvatar uid={user?.uid} name={profile.displayName} uri={profile.photoURL} size={76} radius={26} /><View style={{ flex: 1, gap: 6 }}><Label>YOUR CORNER OF ILEOTAKU</Label><View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Text style={[type.heading, { fontSize: 25, flexShrink: 1 }]}>{profile.displayName}</Text><VerificationBadge user={profile} size={21} /></View><Text style={type.small}>{profile.handle ? `@${profile.handle}` : 'Choose your username below'}</Text></View></View>
    <View style={{ flexDirection: 'row', backgroundColor: c.surface, padding: 22, borderRadius: 20, borderWidth: 1, borderColor: c.border, gap: 30 }}><View><Text style={type.heading}>{profile.readingList?.length ?? 0}</Text><Text style={type.small}>Worlds saved</Text></View><MotionPressable accessibilityLabel="Your following" onPress={() => router.push({ pathname: '/people/[uid]', params: { uid: profile.uid, kind: 'following' } })}><Text style={type.heading}>{profile.following?.length ?? 0}</Text><Text style={type.small}>Following</Text></MotionPressable><MotionPressable accessibilityLabel="Your followers" onPress={() => router.push({ pathname: '/people/[uid]', params: { uid: profile.uid, kind: 'followers' } })}><Text style={type.heading}>{profile.followers?.length ?? 0}</Text><Text style={type.small}>Followers</Text></MotionPressable></View>
    {editing || !profile.handle ? <ProfileEditor onDone={() => setEditing(false)} /> : <><Text style={type.body}>{profile.bio || 'A little about you goes here. Your next chapter is yours to write.'}</Text><Button secondary title="Edit your profile" onPress={() => setEditing(true)} /></>}
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}><Button secondary title="Sticker packs" onPress={() => router.push('/stickers')} /><Button secondary title="Invite friends" onPress={() => router.push('/referrals')} /><Button secondary title="My collections" onPress={() => router.push('/collections')} /><Button secondary title="Goals & achievements" onPress={() => router.push('/reading-goals')} /><Button secondary title="Profile visitors" onPress={() => router.push('/profile-visitors')} /><Button secondary title="Downloads" onPress={() => router.push('/downloads')} /><Button secondary title="Reading history" onPress={() => router.push('/reading-history')} /><Button secondary title="Help & feedback" onPress={() => router.push('/support')} /></View>
    <View style={{ gap: 10, backgroundColor: c.surface, padding: 20, borderRadius: 22 }}><Label>{hasPlatinum(profile) ? 'YOUR PLATINUM WORLD' : 'MAKE ROOM FOR MORE'}</Label>{hasPlatinum(profile) && profile.platinumTagline ? <Text style={type.body}>{profile.platinumTagline}</Text> : null}<Text style={type.small}>{(profile.coins || 0).toLocaleString()} coins · One account on phone and web</Text><Button secondary title={hasPlatinum(profile) ? 'Manage membership & coins' : 'Explore Platinum & pricing'} onPress={() => router.push('/pricing')} /></View>
    {googleSignInAvailable && <GoogleConnection key={user.uid} />}
    <View style={{ gap: 8 }}><Label>CREATE YOUR OWN WORLD</Label>{profile.creatorAccessRevoked ? <Text style={type.body}>Creator access is currently restricted. Contact support to appeal.</Text> : profile.isCreator || profile.isPublisher || profile.isAdmin ? <><Text style={type.body}>Your creator account is shared with the website.</Text><Button secondary title="Creator verification" onPress={() => router.push('/verification')} /><Button secondary title="Enter your native writing studio" onPress={() => router.push('/creator-studio')} /><Button secondary title="Open Animation Studio" onPress={() => router.push('/animation-studio')} /></> : <><Text style={type.body}>Bring your stories and ideas to IleOtaku.</Text><Button title="Become a creator" loading={saving} onPress={() => { void activate(); }} /></>}</View>
    <View style={{ gap: 5 }}>{[...(profile.isAdmin ? [{ icon: 'shield-checkmark-outline' as const, title: 'Staff control room', action: () => router.push('/admin') }] : []), { icon: 'aperture-outline' as const, title: 'Share a story', action: () => router.push('/story-create') }, { icon: 'chatbubbles-outline' as const, title: 'Your messages & circles', action: () => router.push('/messages') }, { icon: 'notifications-outline' as const, title: 'Your activity', action: () => router.push('/notifications') }, { icon: 'add-circle-outline' as const, title: 'Create a post or poll', action: () => router.push('/compose') }, { icon: 'cut-outline' as const, title: 'Clip Studio & drafts', action: () => router.push('/studio') }, { icon: 'options-outline' as const, title: 'Make yourself at home', action: () => router.push('/settings') }, { icon: 'bookmark-outline' as const, title: 'Saved feed moments', action: () => router.push('/saved') }, { icon: 'help-circle-outline' as const, title: 'Show me around', action: () => DeviceEventEmitter.emit(TOUR_EVENT) }, { icon: 'shield-checkmark-outline' as const, title: 'Privacy policy ↗', action: () => { void openBrowserAsync('https://ileotaku.com/privacy'); } }, { icon: 'chatbubble-ellipses-outline' as const, title: 'Help & support ↗', action: () => { void openBrowserAsync('https://ileotaku.com/contact'); } }].map(row => <MotionPressable key={row.title} accessibilityRole="button" onPress={row.action} style={{ paddingVertical: 17, flexDirection: 'row', gap: 13, alignItems: 'center', borderBottomWidth: 1, borderColor: c.border }}><Ionicons name={row.icon} color={c.gold} size={21} /><Text style={{ flex: 1, color: c.text, fontFamily: f.body, fontSize: 13 }}>{row.title}</Text><Ionicons name="chevron-forward" size={16} color={c.dim} /></MotionPressable>)}</View>
    <Button secondary title="Sign out" onPress={() => Alert.alert('Sign out?', 'Your library stays safe in your account.', [{ text: 'Stay here', style: 'cancel' }, { text: 'Sign out', style: 'destructive', onPress: () => { void signOut(firebase().auth).catch(e => Alert.alert('Couldn’t sign out', readableError(e))); } }])} /><View style={{ alignItems: 'center', gap: 10 }}><BrandMark size={40} /><Text style={[type.small, { textAlign: 'center', color: c.dim }]}>ÍléOtaku · Your imagination, at home.</Text></View>
  </ScrollView></SafeAreaView>;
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

function GoogleConnection() {
  const { user } = useSession();
  const [busy, setBusy] = useState(false), [linked, setLinked] = useState(false);
  const connected = linked || user?.providerData?.some(provider => provider.providerId === 'google.com');
  async function connect() {
    if (!user || busy) return;
    setBusy(true);
    try { if (await continueWithGoogle(user.uid) === 'linked') setLinked(true); }
    catch (error) { Alert.alert('Couldn’t connect Google', readableError(error)); }
    finally { setBusy(false); }
  }
  return <View style={{ gap: 10 }}><Label>YOUR ACCOUNT, CONNECTED</Label>{connected ? <Text style={type.body}>Google is connected. Sign in either way and keep the same profile, library and progress.</Text> : <><Text style={type.body}>Add Google sign-in to this account. Your username, library and creator access stay with you.</Text><GoogleButton title="Connect Google" busy={busy} onPress={() => { void connect(); }} /></>}</View>;
}

