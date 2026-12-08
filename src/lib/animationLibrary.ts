import { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, limit, onSnapshot, orderBy, query, setDoc } from 'firebase/firestore';
import { firebase } from './firebase';

/* Where you are in each animation, and your My List: the same users/{uid}/animationProgress and
   users/{uid}/animationList docs the web reads, so you can stop on the phone and resume on the web. */

export interface EpisodeMark { p: number; d: number; done?: boolean; at: number }
export interface SeriesProgress { seriesId: string; episodeId: string; episodeNumber: number; position: number; duration: number; updatedAt: number; episodes: Record<string, EpisodeMark> }
export type ScreenLibrary = { progress: Record<string, SeriesProgress>; list: Record<string, number>; ready: boolean };

/** Reaching the credits (or 92% without credit timings) counts as finished. */
export function isFinished(position: number, duration: number, creditsStart?: number) {
  if (!duration) return false;
  if (creditsStart && creditsStart > 0 && position >= creditsStart) return true;
  return position / duration >= 0.92;
}
/** Where to start an episode: where you left it, unless you finished it or barely began. */
export function resumeAt(mark: EpisodeMark | undefined) {
  if (!mark || mark.done || mark.p < 10 || (mark.d && mark.d - mark.p < 15)) return 0;
  return mark.p;
}

export function useScreenLibrary(uid: string | null | undefined): ScreenLibrary {
  const [state, setState] = useState<ScreenLibrary & { uid?: string }>({ progress: {}, list: {}, ready: false });
  useEffect(() => {
    if (!uid) return;
    const db = firebase().db;
    let progressReady = false, listReady = false;
    const stopProgress = onSnapshot(query(collection(db, 'users', uid, 'animationProgress'), orderBy('updatedAt', 'desc'), limit(60)), snap => {
      progressReady = true;
      const progress: Record<string, SeriesProgress> = {};
      snap.docs.forEach(d => { progress[d.id] = d.data() as SeriesProgress; });
      setState(s => ({ ...s, uid, progress, ready: listReady }));
    }, () => { progressReady = true; setState(s => ({ ...s, uid, ready: listReady })); });
    const stopList = onSnapshot(query(collection(db, 'users', uid, 'animationList'), limit(200)), snap => {
      listReady = true;
      const list: Record<string, number> = {};
      snap.docs.forEach(d => { list[d.id] = Number(d.data().addedAt) || 0; });
      setState(s => ({ ...s, uid, list, ready: progressReady }));
    }, () => { listReady = true; setState(s => ({ ...s, uid, ready: progressReady })); });
    return () => { stopProgress(); stopList(); };
  }, [uid]);
  return uid && state.uid === uid ? state : { progress: {}, list: {}, ready: !uid };
}

export async function saveEpisodeProgress(uid: string, input: { seriesId: string; episodeId: string; episodeNumber: number; position: number; duration: number; creditsStart?: number }) {
  const position = Math.max(0, Math.round(input.position)), duration = Math.max(0, Math.round(input.duration)), at = Date.now();
  const mark: EpisodeMark = { p: position, d: duration, at, ...(isFinished(position, duration, input.creditsStart) ? { done: true } : {}) };
  await setDoc(doc(firebase().db, 'users', uid, 'animationProgress', input.seriesId),
    { seriesId: input.seriesId, episodeId: input.episodeId, episodeNumber: input.episodeNumber, position, duration, updatedAt: at, episodes: { [input.episodeId]: mark } }, { merge: true });
}

export async function setInMyList(uid: string, seriesId: string, inList: boolean) {
  const ref = doc(firebase().db, 'users', uid, 'animationList', seriesId);
  if (inList) await setDoc(ref, { addedAt: Date.now() });
  else await deleteDoc(ref);
}
