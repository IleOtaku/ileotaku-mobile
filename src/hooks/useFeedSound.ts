import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { VolumeManager } from 'react-native-volume-manager';
import { useExperience } from '@/providers/Experience';
import { audioActivity } from '@/lib/audioActivity';
export function useFeedSound() {
  const { preferences, ready } = useExperience();
  const [focused, setFocused] = useState(false), [override, setOverride] = useState<boolean | null>(null);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  const muted = override ?? !preferences.feedSound;
  const current = useRef({ muted, focused, enabled: preferences.volumeUnmutes });
  useEffect(() => { current.current = { muted, focused, enabled: preferences.volumeUnmutes }; }, [muted, focused, preferences.volumeUnmutes]);
  useEffect(() => {
    if (!ready || !focused || Platform.OS === 'web') return;
    let previous: number | undefined, alive = true, eventSeen = false;
    const listener = VolumeManager.addVolumeListener(event => {
      if (event.type && event.type !== 'music') return;
      eventSeen = true;
      const up = previous !== undefined && event.volume > previous + 0.001;
      previous = event.volume;
      const value = current.current;
      if (alive && up && value.focused && value.muted && value.enabled && AppState.currentState === 'active' && !audioActivity()) setOverride(false);
    });
    void VolumeManager.getVolume().then(value => { if (alive && !eventSeen) previous = value.volume; }).catch(() => {});
    return () => { alive = false; listener.remove(); };
  }, [ready, focused]);
  return { muted, toggle: useCallback(() => setOverride(value => !(value ?? !preferences.feedSound)), [preferences.feedSound]) };
}
