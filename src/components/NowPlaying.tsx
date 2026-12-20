import { useEffect, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { doc, onSnapshot } from 'firebase/firestore';
import { firebase } from '@/lib/firebase';
import { safeMediaUrl } from '@/lib/policy';
import { useColors, fonts as f } from '@/lib/theme';
import type { NowPlaying, UserProfile } from '@/shared/webTypes';
import { MotionPressable } from './Motion';

/** What to show for someone's Spotify, or null. Hidden when they turned it off or aren't connected. */
export function nowPlayingView(profile: Pick<UserProfile, 'spotifyConnected' | 'showNowPlaying'> | null | undefined, row: NowPlaying | null | undefined) {
  if (!profile?.spotifyConnected || profile.showNowPlaying === false || !row) return null;
  const live = row.isPlaying && !!row.trackName;
  const track = live ? row.trackName : row.lastTrackName, artist = live ? row.artistName : row.lastArtistName;
  if (!track) return null;
  const url = live ? row.trackUrl : row.lastTrackUrl, art = live ? row.albumArt : row.lastAlbumArt;
  return { live, track, artist: artist || '', url: url && /^https:\/\/open\.spotify\.com\//.test(url) ? url : null, art: safeMediaUrl(art) };
}

/** Someone else's Now Playing, synced by the website (users/{uid}/nowPlaying/default). Read-only. */
export function NowPlayingCard({ uid, profile, compact = false }: { uid: string; profile: Pick<UserProfile, 'spotifyConnected' | 'showNowPlaying'> | null | undefined; compact?: boolean }) {
  const c = useColors(), [row, setRow] = useState<NowPlaying | null>(null);
  const enabled = !!profile?.spotifyConnected && profile.showNowPlaying !== false;
  useEffect(() => {
    if (!enabled || !firebase().auth.currentUser) return;
    return onSnapshot(doc(firebase().db, 'users', uid, 'nowPlaying', 'default'), snap => setRow(snap.exists() ? snap.data() as NowPlaying : null), () => setRow(null));
  }, [uid, enabled]);
  const view = nowPlayingView(profile, row);
  if (!view) return null;
  const open = () => { if (view.url) void Linking.openURL(view.url); };
  if (compact) return <Text numberOfLines={1} style={{ color: '#1DB954', fontFamily: f.body, fontSize: 11 }}>{view.live ? '♪ ' : 'Last played · '}{view.track}{view.artist ? ` · ${view.artist}` : ''}</Text>;
  return <MotionPressable accessibilityRole="link" accessibilityLabel={`${view.live ? 'Listening to' : 'Last played'} ${view.track} by ${view.artist} on Spotify`} disabled={!view.url} onPress={open} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, alignSelf: 'stretch' }}>
    {view.art ? <Image source={{ uri: view.art }} style={{ width: 44, height: 44, borderRadius: 8 }} contentFit="cover" /> : <View style={{ width: 44, height: 44, borderRadius: 8, backgroundColor: '#1DB95433', alignItems: 'center', justifyContent: 'center' }}><Ionicons name="musical-notes" color="#1DB954" size={20} /></View>}
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={{ color: '#1DB954', fontFamily: f.semibold, fontSize: 10, letterSpacing: 1 }}>{view.live ? 'LISTENING NOW ON SPOTIFY' : 'LAST PLAYED ON SPOTIFY'}</Text>
      <Text numberOfLines={1} style={{ color: c.text, fontFamily: f.semibold, fontSize: 14 }}>{view.track}</Text>
      {!!view.artist && <Text numberOfLines={1} style={{ color: c.dim, fontFamily: f.body, fontSize: 12 }}>{view.artist}</Text>}
    </View>
    {!!view.url && <Ionicons name="open-outline" color={c.dim} size={18} />}
  </MotionPressable>;
}
