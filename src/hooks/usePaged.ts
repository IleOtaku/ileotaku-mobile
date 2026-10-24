import { useCallback, useEffect, useRef, useState } from 'react';
import type { Cursor } from '@/lib/data';
import { readableError } from '@/lib/policy';
export function usePaged<T extends { id: string }, C = Cursor>(load: (cursor: C | null) => Promise<{ items: T[]; cursor: C | null; hasMore: boolean }>, key: string) {
  const loader = useRef(load);
  useEffect(() => { loader.current = load; }, [load]);
  const generation = useRef(0), cursor = useRef<C | null>(null), busy = useRef(false);
  const [state, setState] = useState<{ scope: string; items: T[]; loading: boolean; error: string; hasMore: boolean }>({ scope: key, items: [], loading: true, error: '', hasMore: true });
  const request = useCallback(async (reset = false) => {
    if (busy.current && !reset) return;
    const id = reset ? ++generation.current : generation.current;
    busy.current = true;
    setState(previous => previous.scope === key ? { ...previous, loading: true, error: '' } : { scope: key, items: [], loading: true, error: '', hasMore: true });
    try {
      const result = await loader.current(reset ? null : cursor.current);
      if (generation.current !== id) return;
      cursor.current = result.cursor;
      setState(previous => ({ scope: key, items: [...new Map([...(reset || previous.scope !== key ? [] : previous.items), ...result.items].map(item => [item.id, item])).values()], loading: false, error: '', hasMore: result.hasMore }));
    } catch (e) { if (generation.current === id) setState(previous => ({ ...previous, loading: false, error: readableError(e) })); }
    finally { if (generation.current === id) busy.current = false; }
  }, [key]);
  useEffect(() => {
    let active = true;
    cursor.current = null;
    void Promise.resolve().then(() => { if (active) void request(true); });
    // These refs identify requests, not mounted views. Invalidating late results is intentional.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    return () => { active = false; generation.current++; busy.current = false; };
  }, [request]);
  const inScope = state.scope === key;
  return { items: inScope ? state.items : [], loading: !inScope || state.loading, error: inScope ? state.error : '', hasMore: !inScope || state.hasMore, refresh: () => request(true), more: () => (!inScope || state.hasMore) ? request() : Promise.resolve() };
}
