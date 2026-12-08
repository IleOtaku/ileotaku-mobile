import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { saveProject } from '@/lib/videoDrafts';
import { settle, type VideoProject } from '@/lib/videoProject';
import { readableError } from '@/lib/policy';

const LIMIT = 60;

/**
 * The editor's state with undo/redo. `live` edits (a handle being dragged, a slider moving)
 * replace the present without adding history; the gesture's end calls `commit` once.
 * Every change autosaves after a short pause, and leaving or backgrounding saves at once.
 */
export function useProjectHistory(uid: string, initial: VideoProject) {
  const [state, setState] = useState({ past: [] as VideoProject[], present: initial, future: [] as VideoProject[] });
  const [status, setStatus] = useState('Saved on this device');
  const latest = useRef(initial), base = useRef<VideoProject | null>(null), timer = useRef<ReturnType<typeof setTimeout> | null>(null), active = useRef(true);
  function schedule(next: VideoProject) {
    latest.current = next;
    if (timer.current) clearTimeout(timer.current);
    setStatus('Saving…');
    timer.current = setTimeout(() => { void persist(next); }, 600);
  }
  async function persist(value: VideoProject) {
    try { await saveProject(uid, value); if (active.current && latest.current === value) setStatus('Saved on this device'); }
    catch (error) { if (active.current) setStatus(`Not saved: ${readableError(error)}`); throw error; }
  }
  type History = typeof state;
  const current = useRef<History>(state);
  function apply(next: History) { current.current = next; setState(next); }
  /** A finished edit: one undo step. */
  function commit(update: (p: VideoProject) => VideoProject) {
    const s = current.current, before = base.current ?? s.present, raw = update(s.present);
    base.current = null;
    if (raw === s.present && before === s.present) return;
    const next = settle(raw);
    schedule(next);
    apply({ past: [...s.past, before].slice(-LIMIT), present: next, future: [] });
  }
  /** An edit in progress: shown now, recorded when `commit` runs. */
  function live(update: (p: VideoProject) => VideoProject) {
    const s = current.current;
    if (!base.current) base.current = s.present;
    const next = update(s.present);
    latest.current = next;
    apply({ ...s, present: next });
  }
  function undo() {
    const s = current.current, prev = s.past.at(-1);
    if (!prev) return;
    base.current = null; schedule(prev);
    apply({ past: s.past.slice(0, -1), present: prev, future: [s.present, ...s.future] });
  }
  function redo() {
    const s = current.current, next = s.future[0];
    if (!next) return;
    base.current = null; schedule(next);
    apply({ past: [...s.past, s.present], present: next, future: s.future.slice(1) });
  }
  async function flush() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    await persist(latest.current);
    return latest.current;
  }
  useEffect(() => {
    active.current = true;
    const sub = AppState.addEventListener('change', s => { if (s !== 'active') void persist(latest.current).catch(() => {}); });
    return () => { active.current = false; sub.remove(); if (timer.current) clearTimeout(timer.current); void saveProject(uid, latest.current).catch(() => {}); };
    // One instance per account and project; the route keys it by both.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, initial.id]);
  return { project: state.present, canUndo: state.past.length > 0, canRedo: state.future.length > 0, status, commit, live, undo, redo, flush };
}
