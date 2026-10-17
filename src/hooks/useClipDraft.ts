import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { deleteDraft, saveDraft } from '@/lib/clipDrafts';
import { readableError } from '@/lib/policy';
import type { ClipDraft } from '@/lib/studio';

/** A short debounce keeps typing smooth; backgrounding and leaving flush the latest edit. */
export function useClipDraft(uid: string, initial: ClipDraft) {
  const [draft, setDraft] = useState(initial), [status, setStatus] = useState('Saved on this device');
  const latest = useRef(initial), timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const active = useRef(true), finished = useRef(false);
  function clearTimer() { if (timer.current) clearTimeout(timer.current); timer.current = null; }
  async function persist(value: ClipDraft) {
    try { await saveDraft(uid, value); if (active.current && latest.current === value) setStatus('Saved on this device'); }
    catch (error) { if (active.current) setStatus(`Not saved: ${readableError(error)}`); throw error; }
  }
  function change(update: (previous: ClipDraft) => ClipDraft) {
    if (finished.current) return;
    const next = { ...update(latest.current), updatedAt: new Date().toISOString() };
    latest.current = next; clearTimer();
    if (active.current) {
      setDraft(next); setStatus('Saving…');
      timer.current = setTimeout(() => { void persist(next).catch(() => {}); }, 450);
    }
  }
  async function flush() { clearTimer(); if (!finished.current) await persist(latest.current); return latest.current; }
  async function remove() { finished.current = true; clearTimer(); await deleteDraft(uid, initial.id); }
  useEffect(() => {
    active.current = true;
    const listener = AppState.addEventListener('change', state => { if (state !== 'active' && !finished.current) { clearTimer(); void persist(latest.current).catch(() => {}); } });
    return () => { active.current = false; listener.remove(); clearTimer(); if (!finished.current) void saveDraft(uid, latest.current).catch(() => {}); };
    // This instance belongs to one account/draft and is keyed by both in the route.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, initial.id]);
  return { draft, status, change, flush, remove };
}
