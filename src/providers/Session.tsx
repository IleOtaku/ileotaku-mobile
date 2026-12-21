import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { syncReadingPlaces } from '@/lib/readingProgress';
import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import type { UserProfile } from '@/shared/webTypes';
import { firebase } from '@/lib/firebase';
import { firebaseReady } from '@/lib/config';
import { ensureProfile } from '@/lib/auth';
import { readableError } from '@/lib/policy';
import { pingUsage } from '@/lib/usagePing';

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
    const unsubscribe = onAuthStateChanged(firebase().auth, next => {
      const current = ++generation;
      disposeProfile(); setProfile(null); setUser(next); setError('');
      if (!next) { setLoading(false); return; }
      setLoading(true);
      let received = false, hydrated = false;
      const cacheKey = `ileotaku:profile:v1:${next.uid}`;
      const active = () => mounted && current === generation;
      const timeout = setTimeout(() => { if (active() && !hydrated) { setLoading(false); setError('Connect to load your account for the first time on this phone.'); } }, 8000);
      void AsyncStorage.getItem(cacheKey).then(raw => {
        if (!raw || received || !active()) return;
        const cached = JSON.parse(raw) as UserProfile;
        if (cached.uid === next.uid) { hydrated = true; clearTimeout(timeout); setProfile(cached); setLoading(false); }
      }).catch(() => {});
      // Subscribe immediately. A profile-creation transaction must not delay existing web members.
      const unsubscribeProfile = onSnapshot(doc(firebase().db, 'users', next.uid), snap => {
        if (!active()) return;
        if (!snap.exists()) {
          if (!snap.metadata.fromCache) {
            void ensureProfile(next).catch(e => { if (active()) { setError(readableError(e)); setLoading(false); } });
          }
          return;
        }
        received = true; hydrated = true; clearTimeout(timeout);
        const value = { ...snap.data(), uid: next.uid } as UserProfile;
        setProfile(value); setLoading(false); setError('');
        void AsyncStorage.setItem(cacheKey, JSON.stringify(value)).catch(() => {});
      }, e => { if (active()) { setError(readableError(e)); setLoading(false); } });
      disposeProfile = () => { clearTimeout(timeout); unsubscribeProfile(); };

    }, e => { if (mounted) { setError(readableError(e)); setLoading(false); } });
    return () => { mounted = false; generation++; unsubscribe(); disposeProfile(); };
  }, [attempt]);
  useEffect(() => {
    if (!user || !profile) return;
    const sync = () => { void syncReadingPlaces(user.uid, profile.readingProgress).catch(() => {}); };
    sync();
    const sub = AppState.addEventListener('change', state => { if (state === 'active') sync(); });
    return () => sub.remove();
  }, [user, profile]);
  // Daily "someone used the app" count for the admin Usage tab (once per day per account or phone).
  useEffect(() => {
    if (loading) return;
    const ping = () => { void pingUsage(user); };
    ping();
    const sub = AppState.addEventListener('change', state => { if (state === 'active') ping(); });
    return () => sub.remove();
  }, [user, loading]);
  return <Context.Provider value={{ user, profile, loading, error, retry: () => setAttempt(n => n + 1) }}>{children}</Context.Provider>;
}
export function useSession() { return useContext(Context); }
