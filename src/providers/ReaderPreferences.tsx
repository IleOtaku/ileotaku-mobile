import { useEffect } from 'react';
import { useSession } from './Session';
import { useExperience } from './Experience';
import type { ReaderTheme } from '@/lib/experience';
export function ReaderPreferenceSync() {
  const { user, profile } = useSession(), { ready, update } = useExperience();
  const theme = profile?.preferences?.theme;
  useEffect(() => {
    if (!ready || !user || !profile) return;
    const local: ReaderTheme = theme === 'dark' ? 'night' : theme === 'light' ? 'paper' : theme || 'night';
    update({ readerTheme: local });
    // Only a changed web choice/account should replace a local, optimistic selection.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, !!profile, theme, ready, update]);
  return null;
}
