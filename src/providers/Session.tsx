import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import type { UserProfile } from '@/shared/webTypes';
import { firebase } from '@/lib/firebase';
import { firebaseReady } from '@/lib/config';
import { ensureProfile } from '@/lib/auth';
import { readableError } from '@/lib/policy';

interface Session { user: User | null; profile: UserProfile | null; loading: boolean; error: string; retry: () => void }
const Context = createContext<Session>({ user: null, profile: null, loading: true, error: '', retry: () => {} });
export function SessionProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(firebaseReady);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!firebaseReady) return;
    let disposeProfile = () => {}, generation = 0, mounted = true;
    const unsubscribe = onAuthStateChanged(firebase().auth, async next => {
      const current = ++generation;
      disposeProfile(); setProfile(null); setUser(next); setError('');
      if (!next) { setLoading(false); return; }
      setLoading(true);
      try {
        await ensureProfile(next);
        if (!mounted || current !== generation) return;
        disposeProfile = onSnapshot(doc(firebase().db, 'users', next.uid), snap => {
          if (current !== generation) return;
          setProfile(snap.exists() ? { ...snap.data(), uid: next.uid } as UserProfile : null); setLoading(false);
        }, e => { if (mounted && current === generation) { setError(readableError(e)); setLoading(false); } });
      } catch (e) { if (mounted && current === generation) { setError(readableError(e)); setLoading(false); } }
    }, e => { if (mounted) { setError(readableError(e)); setLoading(false); } });
    return () => { mounted = false; generation++; unsubscribe(); disposeProfile(); };
  }, [attempt]);
  return <Context.Provider value={{ user, profile, loading, error, retry: () => setAttempt(n => n + 1) }}>{children}</Context.Provider>;
}
export function useSession() { return useContext(Context); }
