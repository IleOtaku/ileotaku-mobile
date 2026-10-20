import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useIsFocused } from 'expo-router';
import { arrayUnion, collection, doc, runTransaction, setDoc, updateDoc } from 'firebase/firestore';
import { firebase } from '@/lib/firebase';

/** Same history/current-activity contracts as web, counting foreground reading time only. */
export function useReadingSession(uid: string | undefined, workId: string, title: string, coverURL: string, chapterId: string, chapterLabel: string) {
  const focused = useIsFocused();
  useEffect(() => {
    if (!uid || !focused) return;
    const { db, auth } = firebase(), history = doc(collection(db, 'users', uid, 'history')), activity = doc(db, 'users', uid, 'readingActivity', 'current');
    const started = new Date().toISOString();
    let active = AppState.currentState === 'active', since = Date.now(), elapsed = 0, queue = Promise.resolve();
    const owns = () => auth.currentUser?.uid === uid;
    function flush(reading: boolean) {
      const now = Date.now();
      if (active) elapsed += Math.max(0, now - since);
      since = now; active = reading;
      const minutes = elapsed / 60000, timestamp = new Date(now).toISOString();
      queue = queue.catch(() => {}).then(async () => {
        if (!owns()) return;
        await setDoc(history, { mangaId: workId, title, coverURL, chapterLabel, chapterId, readAt: started, readingTimeMinutes: minutes }, { merge: true });
        if (!owns()) return;
        if (reading) {
          await setDoc(activity, { seriesId: workId, seriesTitle: title, chapterId, chapterTitle: chapterLabel, coverImage: coverURL, isReading: true, startedAt: started, lastUpdatedAt: timestamp, nativeSessionId: history.id });
          if (owns()) await updateDoc(doc(db, 'users', uid!), { streakDays: arrayUnion(timestamp.slice(0, 10)), lastActiveAt: timestamp });
        } else await runTransaction(db, async tx => { const row = await tx.get(activity); if (owns() && row.exists() && row.data().nativeSessionId === history.id) tx.update(activity, { isReading: false, lastUpdatedAt: timestamp }); });
      });
      // Telemetry is best-effort; a failed history write cannot strand the reader.
      void queue.catch(() => {});
    }
    flush(active);
    const subscription = AppState.addEventListener('change', state => flush(state === 'active'));
    const timer = setInterval(() => { if (active) flush(true); }, 15000);
    return () => { clearInterval(timer); subscription.remove(); flush(false); };
  }, [uid, focused, workId, title, coverURL, chapterId, chapterLabel]);
}
