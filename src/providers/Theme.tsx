import { createContext, useCallback, useContext, useEffect, useMemo, useLayoutEffect, useRef, useState, type PropsWithChildren } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ColorsContext } from '@/lib/theme';
import { paletteFor, validAccent, type Accent } from '@/lib/themePalette';
import { hasPlatinum } from '@/lib/accountPreferences';
import { useClock } from '@/hooks/useClock';
import { useSession } from './Session';

type ThemeControls = { accent: Accent; ready: boolean; error: string; choose: (accent: Accent) => Promise<void> };
const Controls = createContext<ThemeControls>({ accent: 'gold', ready: false, error: '', choose: async () => {} });
/** App accents are device preferences scoped to the signed-in account. They never grant membership. */
export function ThemeProvider({ children }: PropsWithChildren) {
  const { user, profile } = useSession(), uid = user?.uid;
  const now = useClock(30000), platinum = hasPlatinum(profile, now);
  const [saved, setSaved] = useState<{ uid?: string; accent: Accent; ready: boolean; error: string }>({ accent: 'gold', ready: false, error: '' });
  const identity = useRef(uid), writes = useRef(Promise.resolve());
  useLayoutEffect(() => { identity.current = uid; }, [uid]);
  useEffect(() => {
    if (!uid) return;
    let alive = true;
    void AsyncStorage.getItem(`ileotaku:app-accent:v1:${uid}`).then(value => {
      if (alive) setSaved({ uid, accent: validAccent(value), ready: true, error: '' });
    }).catch(() => { if (alive) setSaved({ uid, accent: 'gold', ready: true, error: 'Your saved accent could not load.' }); });
    return () => { alive = false; };
  }, [uid]);
  const ready = !uid || (saved.uid === uid && saved.ready);
  const accent = uid && saved.uid === uid && platinum ? saved.accent : 'gold';
  const choose = useCallback(async (value: Accent) => {
    if (!uid || !ready || !hasPlatinum(profile)) throw Error('App-wide accents are a Platinum feature.');
    const next = validAccent(value), key = `ileotaku:app-accent:v1:${uid}`;
    const write = writes.current.catch(() => {}).then(() => AsyncStorage.setItem(key, next));
    writes.current = write;
    try {
      await write;
      if (identity.current === uid) setSaved({ uid, accent: next, ready: true, error: '' });
    } catch (error) {
      if (identity.current === uid) setSaved(previous => ({ ...previous, error: 'Your accent could not be saved. Please try again.' }));
      throw error;
    }
  }, [uid, ready, profile]);
  const palette = useMemo(() => paletteFor(accent), [accent]);
  return <ColorsContext.Provider value={palette}><Controls.Provider value={{ accent, ready, error: saved.uid === uid ? saved.error : '', choose }}>{children}</Controls.Provider></ColorsContext.Provider>;
}
export function useAppTheme() { return useContext(Controls); }
