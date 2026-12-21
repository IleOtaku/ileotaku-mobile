import { useState } from 'react';
import { Alert, DeviceEventEmitter, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { signOut } from 'firebase/auth';
import { firebase } from '@/lib/firebase';
import { api } from '@/lib/api';
import { hasPlatinum } from '@/lib/accountPreferences';
import { continueWithGoogle, googleSignInAvailable } from '@/lib/googleAuth';
import { readableError } from '@/lib/policy';
import { obaActiveNow } from '@/shared/oba';
import { useSession } from '@/providers/Session';
import { useColors } from '@/lib/theme';
import { BrandMark } from '@/components/BrandMark';
import { MenuGroup } from '@/components/MenuGroup';
import { TOUR_EVENT } from '@/components/Onboarding';
import { Busy, Notice, type } from '@/components/ui';

/**
 * Everything that used to be a long list of buttons and rows on the You tab, in five groups.
 * Reading tools live in Library and making things lives behind the + button, so neither repeats here.
 */
export default function Menu() {
  const c = useColors();
  const { user, profile, loading } = useSession();
  const [activating, setActivating] = useState(false), [linking, setLinking] = useState(false), [linked, setLinked] = useState(false);
  if (loading) return <Busy />;
  if (!user || !profile) return <Notice title="Sign in to see your menu." action="Step inside" onAction={() => router.push('/auth')} />;
  const oba = obaActiveNow(profile), platinum = hasPlatinum(profile);
  const creator = !!(profile.isCreator || profile.isPublisher || profile.isAdmin) && !profile.creatorAccessRevoked;
  const earns = creator || !!profile.monetized;
  const google = user.providerData?.some(provider => provider.providerId === 'google.com') || linked;
  async function activate() {
    setActivating(true);
    try { await api('/api/creator/account', {}); Alert.alert('Creator tools are on', 'Start a series from the + button, or apply for creator verification here.'); }
    catch (e) { Alert.alert('Couldn’t switch on creator tools', readableError(e)); }
    finally { setActivating(false); }
  }
  async function connectGoogle() {
    if (!user) return;
    setLinking(true);
    try { if (await continueWithGoogle(user.uid) === 'linked') setLinked(true); }
    catch (e) { Alert.alert('Couldn’t connect Google', readableError(e)); }
    finally { setLinking(false); }
  }
  const go = (path: Parameters<typeof router.push>[0]) => () => router.push(path);
  return <ScrollView contentContainerStyle={{ padding: 20, gap: 22, paddingBottom: 60 }}>
    {profile.isAdmin && <MenuGroup rows={[{ icon: 'shield-checkmark', title: 'Staff control room', detail: 'Queues, people, reports and platform health', onPress: go('/admin'), accent: '#8fc1e3' }]} />}
    <MenuGroup title="CREATE & EARN" rows={creator ? [
      { icon: 'create-outline', title: 'Writing & comic studio', detail: 'Your series, drafts and chapters', onPress: go('/creator-studio') },
      { icon: 'film-outline', title: 'Animation studio', onPress: go('/animation-studio') },
      { icon: 'cut-outline', title: 'Clip studio & drafts', onPress: go('/studio') },
      earns && { icon: 'wallet-outline', title: 'Earnings & payouts', onPress: go('/earnings'), accent: c.green },
      earns && { icon: 'analytics-outline', title: 'Insights', onPress: go('/insights') },
      { icon: 'ribbon-outline', title: 'Creator verification', detail: profile.isVerified ? 'You’re verified' : 'Get the blue badge', onPress: go('/verification') },
    ] : profile.creatorAccessRevoked ? [
      { icon: 'alert-circle-outline', title: 'Creator access is restricted', detail: 'Contact support to appeal', onPress: go('/support'), danger: true },
    ] : [
      { icon: 'sparkles-outline', title: 'Become a creator', detail: 'Publish stories, comics and animations. Free.', onPress: () => { void activate(); }, busy: activating },
      earns && { icon: 'wallet-outline', title: 'Earnings & payouts', onPress: go('/earnings'), accent: c.green },
    ]} />
    <MenuGroup title="MEMBERSHIP & STYLE" rows={[
      { icon: 'diamond-outline', title: oba ? 'Your Oba membership' : platinum ? 'Your Platinum membership' : 'Platinum, Oba & coins', detail: `${(profile.coins || 0).toLocaleString()} coins`, onPress: go('/pricing'), accent: '#bdb1e8' },
      (platinum || profile.isFounder || profile.isAdmin) && { icon: 'people-circle-outline', title: 'Members hub & credits', onPress: go('/members') },
      { icon: 'color-wand-outline', title: oba ? 'Flair studio' : 'Flair packs', detail: 'Name effects, auras and entrances', onPress: go(oba ? '/flair' : '/packs') },
      oba && { icon: 'albums-outline', title: 'Flair packs', onPress: go('/packs') },
      { icon: 'happy-outline', title: 'Sticker store', onPress: go('/stickers') },
      { icon: 'images-outline', title: 'My stickers', onPress: go('/my-stickers') },
    ]} />
    <MenuGroup title="YOU & YOUR PEOPLE" rows={[
      { icon: 'gift-outline', title: 'Invite friends', detail: 'Share IleOtaku and spin the referral roulette', onPress: go('/referrals'), accent: c.clay },
      { icon: 'eye-outline', title: 'Profile visitors', onPress: go('/profile-visitors') },
      { icon: 'megaphone-outline', title: 'Advertise on IleOtaku', detail: 'Promote your book, brand or event to readers', onPress: () => { void openBrowserAsync('https://www.ileotaku.com/advertise'); }, external: true },
      { icon: 'musical-notes-outline', title: 'Favourite sounds & tags', onPress: go('/favourites') },
      { icon: 'call-outline', title: 'Calls', onPress: go('/calls') },
    ]} />
    <MenuGroup title="ACCOUNT" rows={[
      { icon: 'options-outline', title: 'Settings', detail: 'Appearance, privacy, notifications, security', onPress: go('/settings') },
      googleSignInAvailable && !google && { icon: 'logo-google', title: 'Connect Google sign-in', detail: 'Sign in either way, same account', onPress: () => { void connectGoogle(); }, busy: linking },
      { icon: 'compass-outline', title: 'Show me around', detail: 'Replay the welcome tour', onPress: () => { router.back(); DeviceEventEmitter.emit(TOUR_EVENT); } },
      { icon: 'help-buoy-outline', title: 'Help centre', onPress: go('/help') },
      { icon: 'chatbubble-ellipses-outline', title: 'Report a problem or send an idea', onPress: go('/support') },
      { icon: 'document-text-outline', title: 'Privacy policy', onPress: () => { void openBrowserAsync('https://ileotaku.com/privacy'); }, external: true },
    ]} />
    <MenuGroup rows={[{ icon: 'log-out-outline', title: 'Sign out', danger: true, onPress: () => Alert.alert('Sign out?', 'Your library stays safe in your account.', [{ text: 'Stay here', style: 'cancel' }, { text: 'Sign out', style: 'destructive', onPress: () => { void signOut(firebase().auth).then(() => router.replace('/(tabs)'), e => Alert.alert('Couldn’t sign out', readableError(e))); } }]) }]} />
    <View style={{ alignItems: 'center', gap: 8, paddingTop: 6 }}><BrandMark size={34} /><Text style={[type.small, { color: c.dim }]}>ÍléOtaku · One account on phone and web</Text></View>
  </ScrollView>;
}
