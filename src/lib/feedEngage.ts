import { api } from './api';
import { firebase } from './firebase';
import { firebaseReady } from './config';

export type EngageKind = 'view' | 'watch' | 'complete' | 'replay' | 'share' | 'profileVisit';

/**
 * Reports one viewer's engagement to the web's /api/feed/engage, which keeps the For You quality
 * counters (unique viewers, watch time, finishes, rewatches, shares). The server counts each person
 * once per action and ignores authors on their own posts. Signed-out viewers aren't counted.
 * Never throws: ranking signals must not break the feed.
 */
export function reportEngagement(postId: string, kind: EngageKind, seconds?: number): void {
  if (!firebaseReady || !firebase().auth.currentUser) return;
  if (kind === 'watch' && !(typeof seconds === 'number' && seconds > 0 && seconds <= 60)) return;
  void api('/api/feed/engage', { postId, kind, ...(kind === 'watch' ? { seconds } : {}) }).catch(() => {});
}
