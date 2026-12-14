import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSession } from '@/providers/Session';
import { hasPlatinum } from '@/lib/accountPreferences';
import { storeDistribution } from '@/lib/distribution';
import { coinsLabel, unlockEpisode } from '@/lib/paidEpisodes';
import { readableError } from '@/lib/policy';
import { useColors } from '@/lib/theme';
import { Button, type } from '../ui';

/** The locked state of a paid episode: unlock with coins or Platinum credits, then reload. */
export function EpisodeUnlock({ seriesId, episodeId, price, unlocked }: { seriesId: string; episodeId: string; price: number; unlocked: () => void }) {
  const c = useColors(), { user, profile } = useSession();
  const [busy, setBusy] = useState<'coins' | 'credits' | null>(null), [error, setError] = useState('');
  async function unlock(method: 'coins' | 'credits') {
    if (!user || busy) return;
    setBusy(method); setError('');
    try { await unlockEpisode(seriesId, episodeId, method); unlocked(); }
    catch (e) { setError(readableError(e)); } finally { setBusy(null); }
  }
  const confirm = (method: 'coins' | 'credits') => Alert.alert('Unlock this episode?', method === 'coins'
    ? `${coinsLabel(price)} will be taken from your Purchased Coins. The server checks the current price first, and an unlocked episode stays yours.`
    : `This uses ${price} of this month’s Platinum credits. An unlocked episode stays yours.`,
  [{ text: 'Cancel', style: 'cancel' }, { text: 'Unlock', onPress: () => { void unlock(method); } }]);
  return (
    <View testID="episode-locked" style={{ borderRadius: 25, padding: 24, gap: 15, backgroundColor: c.surface, borderWidth: 1, borderColor: c.gold + '55' }}>
      <Ionicons name="lock-closed" size={34} color={c.gold} />
      <Text style={type.heading}>Unlock for {coinsLabel(price)}</Text>
      {storeDistribution ? (
        <>
          <Text style={type.body}>This episode isn’t included in your current account access.</Text>
          {!user && <Button title="Sign in to your account" onPress={() => router.push('/auth')} />}
          <Button secondary title="Check my access again" onPress={unlocked} />
        </>
      ) : !user ? (
        <>
          <Text style={type.body}>Sign in to unlock this episode with coins or Platinum credits.</Text>
          <Button title="Sign in to continue" onPress={() => router.push('/auth')} />
        </>
      ) : (
        <>
          <Text style={type.small}>Your balance: {(profile?.coins || 0).toLocaleString()} coins</Text>
          <Button title={`Unlock for ${coinsLabel(price)}`} loading={busy === 'coins'} disabled={!!busy} onPress={() => confirm('coins')} />
          {hasPlatinum(profile) && <Button secondary title={`Use ${price} Platinum credit${price === 1 ? '' : 's'}`} loading={busy === 'credits'} disabled={!!busy} onPress={() => confirm('credits')} />}
          <Button secondary title="Platinum & coin packs" onPress={() => router.push('/pricing')} />
        </>
      )}
      {!!error && <Text accessibilityRole="alert" style={[type.body, { color: c.danger }]}>{error}</Text>}
    </View>
  );
}
