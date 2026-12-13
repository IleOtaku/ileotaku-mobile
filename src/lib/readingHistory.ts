import { collection, deleteDoc, doc, getDocs, limit, orderBy, query, writeBatch } from 'firebase/firestore';
import type { HistoryEntry } from '@/shared/webTypes';
import { firebase } from './firebase';

function owner(uid: string) { if (firebase().auth.currentUser?.uid !== uid) throw Error('Your account changed. Reopen your history.'); }
export async function readingHistory(uid: string) {
  owner(uid);
  const result = await getDocs(query(collection(firebase().db, 'users', uid, 'history'), orderBy('readAt', 'desc'), limit(1000)));
  owner(uid);
  return result.docs.map(row => ({ ...row.data(), id: row.id }) as HistoryEntry);
}
export async function removeHistory(uid: string, id: string) { owner(uid); await deleteDoc(doc(firebase().db, 'users', uid, 'history', id)); }
/** Requery each bounded batch; never hide a failed or interrupted erase as success. */
export async function clearReadingHistory(uid: string, before?: string) {
  owner(uid);
  const { db } = firebase();
  for (;;) {
    const page = await getDocs(query(collection(db, 'users', uid, 'history'), orderBy('readAt'), limit(250)));
    owner(uid);
    const removed = page.docs.filter(row => !before || String(row.data().readAt) < before);
    if (!removed.length) return;
    const batch = writeBatch(db); removed.forEach(row => batch.delete(row.ref)); await batch.commit();
    if (page.size < 250 || removed.length !== page.size) return;
  }
}
export function historySummary(entries: HistoryEntry[], range: 'week' | 'month' | 'all', now = Date.now()) {
  const cutoff = range === 'all' ? 0 : now - (range === 'week' ? 7 : 30) * 86400000;
  const selected = entries.filter(row => { const time = Date.parse(row.readAt); return time >= cutoff && time <= now; });
  const times = selected.map(row => row.readingTimeMinutes).filter((value): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0);
  const titles = new Set(selected.map(row => row.mangaId));
  return { visits: selected.length, titles: titles.size, minutes: times.reduce((sum, value) => sum + value, 0), measured: times.length, longest: times.length ? Math.max(...times) : null };
}
