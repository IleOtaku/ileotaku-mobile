import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { subscribeToSeries } from '@/lib/notifications';
import { followCreator } from '@/lib/social';
import { readableError } from '@/lib/policy';
import { useExperience } from '@/providers/Experience';
import { NativeSheet } from './NativeSheet';
import { Button, type } from './ui';

/** "You're all caught up!" (web SeriesCompletedModal): shown once, when a reader first finishes every chapter of a series. No coins, just the next steps. */
export function CaughtUpSheet({ uid, workId, title, chapterCount, authorId, followingAuthor, close }: { uid: string; workId: string; title: string; chapterCount: number; authorId?: string; followingAuthor: boolean; close: () => void }) {
  const { haptic } = useExperience();
  const [subscribed, setSubscribed] = useState(false), [following, setFollowing] = useState(followingAuthor), [busy, setBusy] = useState<'' | 'notify' | 'follow'>('');
  async function notify() {
    setBusy('notify');
    try { await subscribeToSeries(uid, workId); setSubscribed(true); haptic('success'); } catch (e) { Alert.alert('Couldn’t turn on notifications', readableError(e)); } finally { setBusy(''); }
  }
  async function follow() {
    if (!authorId) return;
    setBusy('follow');
    try { await followCreator(uid, authorId, false); setFollowing(true); haptic('success'); } catch (e) { Alert.alert('Couldn’t follow', readableError(e)); } finally { setBusy(''); }
  }
  return <NativeSheet title="You’re all caught up!" close={close}>
    <View style={{ alignItems: 'center', gap: 10, paddingVertical: 6 }}>
      <Text style={{ fontSize: 48 }} accessibilityElementsHidden>🎉</Text>
      <Text style={[type.body, { textAlign: 'center' }]}>You’ve read all {chapterCount} available {chapterCount === 1 ? 'chapter' : 'chapters'} of {title}.</Text>
    </View>
    <Button title={subscribed ? 'We’ll tell you when a new chapter drops' : 'Notify me when a new chapter drops'} disabled={subscribed} loading={busy === 'notify'} onPress={() => { void notify(); }} />
    {!!authorId && authorId !== uid && !following && <Button secondary title="Follow the creator" loading={busy === 'follow'} onPress={() => { void follow(); }} />}
    <Button secondary title="Close" onPress={close} />
  </NativeSheet>;
}
