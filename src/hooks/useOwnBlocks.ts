import { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { firebase } from '@/lib/firebase';
import { readableError } from '@/lib/policy';
const empty = new Set<string>();
/** Keeps blocks made on another screen or the website visible without a feed refresh. */
export function useOwnBlocks(uid?: string) {
  const [state, setState] = useState<{ uid: string; ids: Set<string>; error: string } | null>(null), [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(collection(firebase().db, 'users', uid, 'blocked'), snap => setState({ uid, ids: new Set(snap.docs.map(row => row.id)), error: '' }), error => setState({ uid, ids: empty, error: readableError(error) }));
  }, [uid, attempt]);
  return { ids: state?.uid === uid ? state?.ids ?? empty : empty, error: state?.uid === uid ? state?.error ?? '' : '', retry: () => setAttempt(value => value + 1) };
}
