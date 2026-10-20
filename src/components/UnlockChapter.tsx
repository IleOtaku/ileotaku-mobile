import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSession } from '@/providers/Session';
import { api } from '@/lib/api';
import { readableError } from '@/lib/policy';
import type { PublishedChapter, PublishedSeries } from '@/shared/webTypes';
import { Button, Label, type } from './ui';
import { storeDistribution } from '@/lib/distribution';
export function UnlockChapter({ work, chapter, reload }: { work: PublishedSeries; chapter: PublishedChapter; reload: () => void }) {
  const { user, profile } = useSession(), [busy, setBusy] = useState(false), [error, setError] = useState('');
  async function unlock() {
    if (!user || busy || storeDistribution) return;
    setBusy(true); setError('');
    try { await api('/api/chapters/unlock', { workId: work.id, chapterId: chapter.id }); reload(); }
    catch (e) { setError(readableError(e)); } finally { setBusy(false); }
  }
  if (storeDistribution) return <View style={{ flex: 1, justifyContent: 'center', padding: 28, gap: 18 }}><Label>THE NEXT CHAPTER</Label><Text style={type.title}>{chapter.title || `Chapter ${chapter.chapterNumber}`}</Text><Text style={type.body}>This chapter isn’t included in your current account access.</Text>{!user && <Button title="Sign in to your account" onPress={() => router.push('/auth')} />}<Button secondary title="Check my access again" onPress={reload} /><Button secondary title="Explore more stories" onPress={() => router.replace('/(tabs)')} /></View>;
  return <View style={{ flex: 1, justifyContent: 'center', padding: 28, gap: 18 }}><Label>THE NEXT CHAPTER</Label><Text style={type.title}>{chapter.title || `Chapter ${chapter.chapterNumber}`}</Text><Text style={type.body}>Unlock this chapter with {chapter.coinPrice || 0} coins, or read with Platinum.</Text><Text style={type.small}>Your balance: {(profile?.coins || 0).toLocaleString()} coins</Text>{user ? <Button title={`Unlock for ${chapter.coinPrice || 0} coins`} loading={busy} onPress={() => Alert.alert('Unlock this chapter?', 'The server checks the current price before deducting coins. An unlocked chapter stays in your account.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Unlock', onPress: () => { void unlock(); } }])} /> : <Button title="Sign in to continue" onPress={() => router.push('/auth')} />}<Button secondary title="Platinum & coin packs" onPress={() => router.push('/pricing')} /><Button secondary title="I’ve upgraded — try again" onPress={reload} />{!!error && <Text accessibilityRole="alert" style={type.body}>{error}</Text>}</View>;
}
