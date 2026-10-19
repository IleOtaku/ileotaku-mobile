import { createContext, useCallback, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { AccessibilityInfo, AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { useReducedMotion } from 'react-native-reanimated';
import { defaultPreferences, normalizePreferences, type ExperiencePreferences } from '@/lib/experience';
const STORAGE_KEY = 'ileotaku:experience:v1';
type Experience = {
  preferences: ExperiencePreferences; ready: boolean; reducedMotion: boolean; storageError: boolean;
  update: (patch: Partial<ExperiencePreferences>) => void;
  haptic: (kind?: 'selection' | 'success') => void;
};
// Error-boundary buttons can render outside the root provider. Keep that fallback still and silent.
const Context = createContext<Experience>({ preferences: defaultPreferences, ready: false, reducedMotion: true, storageError: false, update: () => {}, haptic: () => {} });
export function ExperienceProvider({ children }: PropsWithChildren) {
  const initialReduced = useReducedMotion();
  const [systemReduced, setSystemReduced] = useState(initialReduced), [preferences, setPreferences] = useState(defaultPreferences), [ready, setReady] = useState(false), [storageError, setStorageError] = useState(false);
  const writes = useRef(Promise.resolve()), latest = useRef(defaultPreferences);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (alive) setSystemReduced(value); }).catch(() => {});
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setSystemReduced);
    void AsyncStorage.getItem(STORAGE_KEY).then(raw => { if (alive && raw) { latest.current = normalizePreferences(JSON.parse(raw)); setPreferences(latest.current); } }).catch(() => { if (alive) setStorageError(true); }).finally(() => { if (alive) setReady(true); });
    return () => { alive = false; listener.remove(); };
  }, []);
  const update = useCallback((patch: Partial<ExperiencePreferences>) => {
    if (!ready) return;
    const next = normalizePreferences({ ...latest.current, ...patch });
    latest.current = next;
    setPreferences(next);
    writes.current = writes.current.catch(() => {}).then(() => AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next))).then(() => setStorageError(false), () => setStorageError(true));
  }, [ready]);
  const haptic = useCallback((kind: 'selection' | 'success' = 'selection') => {
    if (!preferences.haptics || Platform.OS === 'web' || AppState.currentState !== 'active') return;
    void (kind === 'success' ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success) : Haptics.selectionAsync()).catch(() => {});
  }, [preferences.haptics]);
  return <Context.Provider value={{ preferences, ready, reducedMotion: systemReduced || preferences.motion === 'reduced', storageError, update, haptic }}>{children}</Context.Provider>;
}
export function useExperience() {
  return useContext(Context);
}
