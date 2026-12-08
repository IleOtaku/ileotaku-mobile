import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { publishWritingDraft, saveWritingDraft, type ChapterInput } from '@/lib/creatorStudio';
import { uploadMessageAttachment } from '@/lib/messageMedia';
import { recordSnapshot } from '@/lib/writingTools';
import { effectiveCreatorChapterPrice } from '@/shared/chapterPricing';
import { readableError } from '@/lib/policy';
import type { ChapterDraft, UserProfile } from '@/shared/webTypes';

export interface Page { uri: string; url?: string; name: string; mimeType: string; width?: number; height?: number }
export interface ChapterState { title: string; body: string; number: string; price: string; pages: Page[] }

/**
 * One chapter being written. Every keystroke is kept on the device (the same key the old editor
 * used, so nothing in progress is lost); "Save" and "Publish" go to the shared writing room the
 * website opens too. Saves also leave a version in the chapter's history.
 */
export function useChapterDraft({ uid, workId, initial, profile, format, readOnly }: { uid: string; workId: string; initial: ChapterDraft; profile: UserProfile; format: 'prose' | 'manga'; readOnly: boolean }) {
  const key = `ileotaku:writing:v1:${uid}:${workId}:${initial.id}`;
  const [state, setState] = useState<ChapterState>({ title: initial.title, body: initial.content ?? '', number: String(initial.chapterNumber), price: String(initial.coinPrice), pages: (initial.images ?? []).map(uri => ({ uri, url: uri, name: 'page.jpg', mimeType: 'image/jpeg' })) });
  const [ready, setReady] = useState(readOnly), [busy, setBusy] = useState(false), [status, setStatus] = useState(''), [error, setError] = useState(''), [cloudSavedAt, setCloudSavedAt] = useState(initial.savedAt);
  const latest = useRef(state), controller = useRef<AbortController | null>(null), lock = useRef(false), timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const writeLocal = (value: ChapterState) => AsyncStorage.setItem(key, JSON.stringify({ ...value, updatedAt: Date.now() })).catch(() => {});

  useEffect(() => {
    if (readOnly) return;
    let live = true;
    void AsyncStorage.getItem(key).then(raw => {
      if (!live) return;
      try {
        const saved = raw ? JSON.parse(raw) : null;
        if (saved && saved.updatedAt > Date.parse(initial.savedAt || '1970-01-01')) {
          const next: ChapterState = {
            title: typeof saved.title === 'string' ? saved.title : latest.current.title,
            body: typeof saved.body === 'string' ? saved.body : latest.current.body,
            number: typeof saved.number === 'string' ? saved.number : latest.current.number,
            price: typeof saved.price === 'string' ? saved.price : latest.current.price,
            pages: Array.isArray(saved.pages) ? saved.pages.filter((p: Page) => p && typeof p.uri === 'string') : latest.current.pages,
          };
          latest.current = next; setState(next);
        }
      } catch { /* A damaged local copy falls back to the cloud draft. */ }
      setReady(true);
    }).catch(() => { if (live) setReady(true); });
    const sub = AppState.addEventListener('change', s => { if (s !== 'active') void writeLocal(latest.current); });
    return () => { live = false; sub.remove(); controller.current?.abort(); if (timer.current) clearTimeout(timer.current); void writeLocal(latest.current); };
    // One instance per chapter; the route keys it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  function update(patch: Partial<ChapterState> | ((s: ChapterState) => Partial<ChapterState>)) {
    if (readOnly) return;
    const next = { ...latest.current, ...(typeof patch === 'function' ? patch(latest.current) : patch) };
    latest.current = next; setState(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void writeLocal(next); }, 400);
  }

  async function prepare(): Promise<ChapterInput> {
    const s = latest.current, images: string[] = [];
    controller.current = new AbortController();
    for (let i = 0; i < s.pages.length; i++) {
      const page = latest.current.pages[i] ?? s.pages[i]!;
      if (page.url) { images.push(page.url); continue; }
      const result = await uploadMessageAttachment(uid, 'feed', { uri: page.uri, name: page.name, mimeType: page.mimeType, kind: 'image' }, false, controller.current.signal, p => setStatus(`Uploading page ${i + 1} of ${s.pages.length} · ${p}%`));
      if (!result.mediaUrl) throw Error(`Page ${i + 1} couldn’t upload.`);
      images.push(result.mediaUrl);
      // Remember finished uploads, so a retry only sends what's left.
      update(cur => ({ pages: cur.pages.map(p => p.uri === page.uri && !p.url ? { ...p, url: result.mediaUrl! } : p) }));
    }
    const number = Number(latest.current.number);
    return { chapterNumber: number, title: latest.current.title.trim(), coinPrice: effectiveCreatorChapterPrice(number, Number(latest.current.price) || 0, profile), images, ...(format === 'prose' ? { content: latest.current.body } : {}) };
  }

  async function save(publish = false) {
    if (lock.current || readOnly) return false;
    lock.current = true; setBusy(true); setError('');
    try {
      const input = await prepare();
      if (publish) {
        setStatus('Publishing…');
        await publishWritingDraft(uid, workId, initial.id, input);
        await recordSnapshot(uid, workId, initial.id, { title: input.title, text: input.content ?? '', label: 'Published' }).catch(() => {});
        await AsyncStorage.removeItem(key);
        setStatus('Published');
      } else {
        setStatus('Saving to your writing room…');
        await saveWritingDraft(uid, workId, initial.id, input);
        if (format === 'prose') await recordSnapshot(uid, workId, initial.id, { title: input.title, text: input.content ?? '' }).catch(() => {});
        setCloudSavedAt(new Date().toISOString());
        setStatus('Saved · continue here or on the web');
      }
      return true;
    } catch (e) {
      setError(controller.current?.signal.aborted ? 'Stopped. Uploaded pages are kept.' : readableError(e));
      setStatus('');
      return false;
    } finally { lock.current = false; setBusy(false); }
  }

  return { state, update, ready, busy, status, error, setError, cloudSavedAt, save, stop: () => controller.current?.abort() };
}
