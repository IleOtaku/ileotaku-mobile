import { useCallback, useEffect, useRef, useState } from 'react';
import type { Cursor } from '@/lib/data';
import { readableError } from '@/lib/policy';
export function usePaged<T extends { id: string }>(load: (cursor: Cursor) => Promise<{ items: T[]; cursor: Cursor; hasMore: boolean }>, key: string) {
  const loader = useRef(load);
  useEffect(() => { loader.current = load; }, [load]);
  const generation = useRef(0), cursor = useRef<Cursor>(null), busy = useRef(false);
  const [items, setItems] = useState<T[]>([]), [loading, setLoading] = useState(true), [error, setError] = useState(''), [hasMore, setHasMore] = useState(true);
  const request = useCallback(async (reset = false) => {
    if (busy.current && !reset) return;
    const id = reset ? ++generation.current : generation.current;
    busy.current = true; setLoading(true); setError('');
    try {
      const result = await loader.current(reset ? null : cursor.current);
      if (generation.current !== id) return;
      cursor.current = result.cursor; setHasMore(result.hasMore);
      setItems(prev => [...new Map([...(reset ? [] : prev), ...result.items].map(item => [item.id, item])).values()]);
    } catch (e) { if (generation.current === id) setError(readableError(e)); }
    finally { if (generation.current === id) { busy.current = false; setLoading(false); } }
  }, []);
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => { if (active) { setItems([]); cursor.current = null; setHasMore(true); void request(true); } });
    // These refs identify requests, not mounted views. Invalidating late results is intentional.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    return () => { active = false; generation.current++; busy.current = false; };
  }, [key, request]);
  return { items, loading, error, hasMore, refresh: () => request(true), more: () => hasMore ? request() : Promise.resolve() };
}
