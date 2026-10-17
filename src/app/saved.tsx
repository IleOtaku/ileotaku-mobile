import { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSession } from '@/providers/Session';
import { savedFeedPage } from '@/lib/social';
import { useOwnBlocks } from '@/hooks/useOwnBlocks';
import { usePaged } from '@/hooks/usePaged';
import { FeedPager } from '@/components/FeedPager';
import { IconButton, Notice, type } from '@/components/ui';
export default function Saved() {
  const { user, profile } = useSession(), [muted, setMuted] = useState(true);
  const blocks = useOwnBlocks(user?.uid);
  const page = usePaged(cursor => profile && user ? savedFeedPage(profile, cursor) : Promise.resolve({ items: [], cursor: null, hasMore: false }), `${user?.uid ?? 'guest'}:${!!profile}:${profile?.isAdult}:${profile?.following?.join(',') ?? ''}:${[...blocks.ids].sort().join(',')}`);
  if (!user) return <Notice title="Keep the moments that move you." detail="Sign in to save clips and posts, then come back to them here." action="Sign in" onAction={() => router.push('/auth')} />;
  return <View style={{ flex: 1 }}><View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, paddingBottom: 12 }}><Text style={type.heading}>Saved moments</Text><IconButton name={muted ? 'volume-mute-outline' : 'volume-high-outline'} label={muted ? 'Turn sound on' : 'Mute sound'} onPress={() => setMuted(!muted)} /></View><FeedPager blocks={blocks} page={page} muted={muted} emptyTitle="A space for your favorite moments." emptyDetail="Tap the bookmark on a feed post to keep it here. Unavailable posts stay hidden." /></View>;
}
