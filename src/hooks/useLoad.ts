import { useCallback, useEffect, useRef, useState } from 'react';
import { readableError } from '@/lib/policy';
/** Result scopes prevent a previous account or route from appearing for even one render. */
export function useLoad<T>(loader: (signal: AbortSignal) => Promise<T>, key: string) {
  const loadRef = useRef(loader);
  useEffect(() => { loadRef.current = loader; }, [loader]);
  const generation = useRef(0), controller = useRef<AbortController | null>(null);
  const [state, setState] = useState<{ scope: string; data: T | null; loading: boolean; error: string }>({ scope: key, data: null, loading: true, error: '' });
  const reload = useCallback(async () => {
    controller.current?.abort();
    const pending = new AbortController(); controller.current = pending;
    const id = ++generation.current;
    setState(previous => ({ scope: key, data: previous.scope === key ? previous.data : null, loading: true, error: '' }));
    try { const data = await loadRef.current(pending.signal); if (id === generation.current) setState({ scope: key, data, loading: false, error: '' }); }
    catch (e) { if (id === generation.current) setState(previous => ({ ...previous, loading: false, error: readableError(e) })); }
  }, [key]);
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => { if (active) void reload(); });
    // This is a request generation counter, not a mounted view ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    return () => { active = false; generation.current++; controller.current?.abort(); };
  }, [reload]);
  return { data: state.scope === key ? state.data : null, loading: state.scope !== key || state.loading, error: state.scope === key ? state.error : '', reload };
}
