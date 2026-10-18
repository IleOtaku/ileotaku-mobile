import { useLocalSearchParams } from 'expo-router';
import { doc, getDoc } from 'firebase/firestore';
import { useSession } from '@/providers/Session';
import { useLoad } from '@/hooks/useLoad';
import { useOwnBlocks } from '@/hooks/useOwnBlocks';
import { firebase } from '@/lib/firebase';
import { normalizePost } from '@/lib/social';
import { FeedPager } from '@/components/FeedPager';
import type { CreatorPost } from '@/shared/webTypes';
export default function Moment() {
  const { id } = useLocalSearchParams<{ id: string }>(),
    { user } = useSession(),
    blocks = useOwnBlocks(user?.uid);
  const load = useLoad(async () => {
    const snapshot = await getDoc(doc(firebase().db, 'creatorFeed', id));
    return snapshot.exists()
      ? [normalizePost(snapshot.data() as CreatorPost, snapshot.id)]
      : [];
  }, `${id}:${user?.uid}`);
  return (
    <FeedPager
      respectReach={false}
      blocks={blocks}
      muted={false}
      page={{
        items: load.data ?? [],
        loading: load.loading,
        error: load.error,
        hasMore: false,
        refresh: load.reload,
        more: async () => {},
      }}
      emptyTitle="This moment isn’t available."
      emptyDetail="It may have been removed, or the creator has limited who can see it."
    />
  );
}
