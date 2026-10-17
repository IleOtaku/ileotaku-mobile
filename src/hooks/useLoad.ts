import { useCallback, useEffect, useRef, useState } from 'react';
import { readableError } from '@/lib/policy';
/** Drops late responses after unmount, a user switch, or a newer request. */
export function useLoad<T>(loader: (signal: AbortSignal) => Promise<T>, key: string) {
  const loadRef = useRef(loader);
  useEffect(() => { loadRef.current = loader; }, [loader]);
  const generation = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const reload = useCallback(async () => {
    controller.current?.abort();
    const pending = new AbortController(); controller.current = pending;
    const id = ++generation.current; setLoading(true); setError('');
    try { const value = await loadRef.current(pending.signal); if (id === generation.current) setData(value); }
    catch (e) { if (id === generation.current) setError(readableError(e)); }
    finally { if (id === generation.current) setLoading(false); }
  }, []);
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => { if (active) { setData(null); void reload(); } });
    // This is a request generation counter, not a mounted DOM ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    return () => { active = false; generation.current++; controller.current?.abort(); };
  }, [key, reload]);
  return { data, loading, error, reload };
}
