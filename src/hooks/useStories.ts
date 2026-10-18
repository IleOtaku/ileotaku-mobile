import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { subscribeStories, liveStories } from "@/lib/stories";
import { readableError } from "@/lib/policy";
import { useSession } from "@/providers/Session";
import { useOwnBlocks } from "./useOwnBlocks";
import { useClock } from "./useClock";
import type { Story } from "@/shared/webTypes";
export function useStories() {
  const { user } = useSession(),
    uid = user?.uid,
    blocks = useOwnBlocks(uid),
    now = useClock();
  const [data, setData] = useState<{
    uid?: string;
    stories: Story[];
    error: string;
    loading: boolean;
  }>({ stories: [], error: "", loading: true });
  useFocusEffect(
    useCallback(() => {
      if (!uid) return;
      return subscribeStories(
        (stories) => setData({ uid, stories, error: "", loading: false }),
        (error) =>
          setData({
            uid,
            stories: [],
            error: readableError(error),
            loading: false,
          }),
      );
    }, [uid]),
  );
  return {
    stories:
      uid && data.uid === uid ? liveStories(data.stories, blocks.ids, now) : [],
    loading: !!uid && (data.uid !== uid || data.loading),
    error: data.uid === uid ? data.error : "",
  };
}
