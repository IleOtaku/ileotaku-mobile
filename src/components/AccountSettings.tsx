import { bubbleStyles, bubbleColors } from '@/lib/dmAppearance';
import { useMemo , useState } from 'react';
import { Alert, Switch, Text, View } from 'react-native';
import { sendEmailVerification, sendPasswordResetEmail } from 'firebase/auth';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { firebase } from '@/lib/firebase';
import { hasPlatinum, saveAccountPreferences, saveNotificationPreference } from '@/lib/accountPreferences';
import { setUserDmPreference } from '@/lib/messages';
import { readableError } from '@/lib/policy';
import { useSession } from '@/providers/Session';
import { scheduleReadingReminder } from '@/providers/Reminders';
import type { NotificationCategoryPreferences } from '@/shared/webTypes';
import { type Colors, useColors } from '@/lib/theme';
import { Button, Field, Label, type } from './ui';
const categories: [keyof NotificationCategoryPreferences, string][] = [
  ['newDM', 'Direct messages'], ['newChapterFollowedSeries', 'Series you follow'], ['newChapterFollowedCreator', 'New creator chapters'],
  ['commentReply', 'Comment replies'], ['postLike', 'Likes'], ['newFollower', 'Followers'], ['mention', 'Mentions'],
  ['workApprovedRejected', 'Work reviews'], ['tipReceived', 'Tips'], ['newReaderOnSeries', 'New readers'], ['chapterMilestone', 'Chapter milestones'],
  ['profileVisit', 'Profile visits'], ['announcements', 'Announcements'], ['newFeatures', 'Product updates'],
];
export function AccountSettings() {
  const { user, profile } = useSession();
  return user && profile ? <SignedInSettings key={user.uid} /> : <Button title="Sign in to personalize your account" onPress={() => router.push('/auth')} />;
}
function SignedInSettings() {
  const c = useColors();
  const card = useMemo(() => createCard(c), [c]);

  const { user, profile } = useSession();
  const [busy, setBusy] = useState(false), [tagline, setTagline] = useState(profile?.platinumTagline || ''), [genre, setGenre] = useState(profile?.favoriteGenre || ''), [reminder, setReminder] = useState(profile?.reminderTime || '20:00');
  if (!user || !profile) return null;
  const uid = user.uid, platinum = hasPlatinum(profile);
  async function act(operation: () => Promise<unknown>, message?: string) {
    if (busy) return;
    setBusy(true);
    try { await operation(); if (message) Alert.alert('Saved', message); } catch (error) { Alert.alert('Couldn’t save that', readableError(error)); } finally { setBusy(false); }
  }
  const toggle = (label: string, value: boolean, change: (value: boolean) => void) => <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 7 }}><Text style={[type.body, { flex: 1 }]}>{label}</Text><Switch accessibilityLabel={label} value={value} disabled={busy} onValueChange={change} trackColor={{ true: c.gold }} /></View>;
  return <>
    <View style={card}><Label>YOUR ACCOUNT</Label><Text style={type.heading}>{profile.displayName}</Text><Text style={type.small}>@{profile.handle || 'reader'} · {user.email}</Text><Field label="Favorite genre" value={genre} onChangeText={setGenre} maxLength={40} /><Button secondary title="Save favorite genre" disabled={busy} onPress={() => { void act(() => saveAccountPreferences(uid, { favoriteGenre: genre.trim() })); }} /><Button secondary title={platinum ? 'Your Platinum membership' : 'Explore Platinum & pricing'} onPress={() => router.push('/pricing')} /></View>
    <View style={card}><Label>PRIVACY & CONVERSATIONS</Label>{toggle('Share reading activity', profile.showReadingActivity !== false, value => { void act(() => saveAccountPreferences(uid, { showReadingActivity: value })); })}
    {platinum && <><Text style={type.small}>Who can see your reading activity?</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{(['everyone', 'followers', 'nobody'] as const).map(value => <Button key={value} secondary title={`${(profile.readingActivityVisibility || 'everyone') === value ? '✓ ' : ''}${value}`} disabled={busy} onPress={() => { void act(() => saveAccountPreferences(uid, { readingActivityVisibility: value })); }} />)}</View>{toggle('Keep my profile visits anonymous', profile.hideProfileVisits === true, value => { void act(() => saveAccountPreferences(uid, { hideProfileVisits: value })); })}</>}
    {platinum && toggle('Send read receipts', profile.dmPreferences?.sendReadReceipts !== false, value => { void act(() => setUserDmPreference(uid, 'sendReadReceipts', value)); })}
    {platinum && <><Label>YOUR MESSAGE PALETTE</Label><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{bubbleStyles.map(item => <Button key={item.id} secondary title={`${(profile.dmPreferences?.bubbleStyle || 1) === item.id ? '✓ ' : ''}${item.label}`} disabled={busy} onPress={() => { void act(() => setUserDmPreference(uid, 'bubbleStyle', item.id)); }} />)}</View>{toggle('Use my palette in every conversation', profile.dmPreferences?.universalBubble !== false, value => { void act(() => setUserDmPreference(uid, 'universalBubble', value)); })}<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{bubbleColors.map(item => <Button key={item.value} secondary title={`${profile.dmPreferences?.bubbleColor === item.value ? '✓ ' : ''}${item.label}`} style={{ backgroundColor: item.value.startsWith('#') ? item.value : '#34264e' }} disabled={busy} onPress={() => { void act(() => setUserDmPreference(uid, 'bubbleColor', item.value)); }} />)}</View></>}
    </View>
    <View style={card}><Label>CHOOSE YOUR NOTIFICATIONS</Label><Text style={type.small}>These choices sync with your web account. Your activity inbox keeps its history.</Text>{categories.map(([key, label]) => toggle(label, profile.notificationPreferences?.[key] !== false, value => { void act(() => saveNotificationPreference(uid, key, value)); }))}</View>
    {platinum && <View style={card}><Label>PLATINUM, YOUR WAY</Label><Field label="Profile tagline" value={tagline} onChangeText={setTagline} maxLength={40} /><Button secondary title="Save tagline" disabled={busy} onPress={() => { void act(() => saveAccountPreferences(uid, { platinumTagline: tagline.trim() })); }} /><Field label="Daily reading reminder · HH:mm" value={reminder} onChangeText={setReminder} maxLength={5} keyboardType="numbers-and-punctuation" /><Button secondary title="Set daily reminder" disabled={busy} onPress={() => { void act(async () => { if (!(await Notifications.requestPermissionsAsync()).granted) throw Error('Allow notifications in phone settings first.'); await scheduleReadingReminder(uid, reminder); await saveAccountPreferences(uid, { reminderTime: reminder }); }, 'Your reminder is scheduled at the selected local time.'); }} />{profile.reminderTime && <Button secondary title="Turn off reading reminder" disabled={busy} onPress={() => { void act(async () => { await scheduleReadingReminder(); await saveAccountPreferences(uid, { reminderTime: '' }); }); }} />}</View>}
    <View style={card}><Label>ACCOUNT & SECURITY</Label><Text style={type.small}>{user.emailVerified ? 'Your email is verified.' : 'Your email has not been verified yet.'}</Text>{!user.emailVerified && <Button secondary title="Send verification email" disabled={busy} onPress={() => { void act(() => sendEmailVerification(user), 'Check your email for the verification link.'); }} />}{user.providerData.some(provider => provider.providerId === 'password') && <Button secondary title="Email me a password reset link" disabled={busy} onPress={() => { void act(() => sendPasswordResetEmail(firebase().auth, user.email!), 'Check your email to reset your password.'); }} />}<Text style={type.small}>Your account, library, messages and membership are shared with ileotaku.com.</Text><Button secondary title="Account deletion" onPress={() => router.push('/delete-account')} /></View>
  </>;
}
const createCard = (c: Colors) => ({ gap: 14, padding: 20, borderRadius: 22, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border });
