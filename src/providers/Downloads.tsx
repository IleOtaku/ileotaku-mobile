import { createContext, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { AppState } from 'react-native';
import { cleanInterruptedDownloads, downloadBook, type DownloadProgress } from '@/lib/offlineBooks';
import type { PublishedChapter, PublishedSeries } from '@/shared/webTypes';
import { readableError } from '@/lib/policy';
import { useSession } from './Session';
interface Downloads { progress: DownloadProgress | null; busy: boolean; error: string; revision: number; start: (work: PublishedSeries, list: PublishedChapter[], ids?: string[]) => void; cancel: () => void }
const Context = createContext<Downloads>({ progress: null, busy: false, error: '', revision: 0, start: () => {}, cancel: () => {} });
export function DownloadsProvider({ children }: PropsWithChildren) {
  const { user } = useSession();
  return <AccountDownloads key={user?.uid ?? 'guest'}>{children}</AccountDownloads>;
}
function AccountDownloads({ children }: PropsWithChildren) {
  const { user, profile } = useSession();
  const uid = user?.uid;
  const [progress, setProgress] = useState<DownloadProgress | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState(''), [revision, setRevision] = useState(0);
  const controller = useRef<AbortController | null>(null), live = useRef(true);
  useEffect(() => {
    live.current = true;
    if (uid) { try { cleanInterruptedDownloads(uid); } catch { /* best-effort temporary file cleanup */ } }
    const sub = AppState.addEventListener('change', state => {
      if (state === 'background' && controller.current) { setError('Download paused when the app closed. Completed chapters are saved; tap Download again to continue.'); controller.current.abort(); }
    });
    return () => { live.current = false; controller.current?.abort(); sub.remove(); };
  }, [uid]);
  function start(work: PublishedSeries, list: PublishedChapter[], ids = list.map(chapter => chapter.id)) {
    if (!user || !profile || controller.current) return;
    const pending = new AbortController(); controller.current = pending; setBusy(true); setError('');
    let completed = 0;
    void downloadBook(user.uid, profile, work, list, ids, pending.signal, value => { if (live.current) { setProgress(value); if (value.completed !== completed) { completed = value.completed; setRevision(n => n + 1); } } }).catch(e => { if (live.current && !pending.signal.aborted) setError(readableError(e)); }).finally(() => { if (live.current) { controller.current = null; setBusy(false); setRevision(n => n + 1); } });
  }
  return <Context.Provider value={{ progress, busy, error, revision, start, cancel: () => { controller.current?.abort(); setError('Download stopped. Completed chapters are saved.'); } }}>{children}</Context.Provider>;
}
export function useDownloads() { return useContext(Context); }
