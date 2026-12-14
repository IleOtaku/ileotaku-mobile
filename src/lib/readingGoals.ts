import { arrayUnion, collection, doc, getDocs, limit, orderBy, query, runTransaction, where } from 'firebase/firestore';
import type { ReadingChallenge, UserProfile } from '@/shared/webTypes';
import { firebase } from './firebase';
import { hasPlatinum } from './accountPreferences';
import { achievements, achievementUnlocked } from './readingInsights';
import { api } from './api';
function own(uid: string) { if (firebase().auth.currentUser?.uid !== uid) throw Error('Sign in again to open your reading goals.'); }
function monthly(uid: string) { return doc(firebase().db, 'challenges', uid, 'entries', 'monthly_' + new Date().toISOString().slice(0, 7)); }
function goal(uid: string, profile: UserProfile): ReadingChallenge {
  return { id: 'monthly_' + new Date().toISOString().slice(0, 7), uid, type: 'monthly_chapters', target: hasPlatinum(profile) ? 50 : 20, current: 0, period: new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' }), reward: hasPlatinum(profile) ? 200 : 50, completed: false, createdAt: new Date().toISOString() };
}
export async function readingGoals(uid: string, profile: UserProfile) {
  own(uid);
  await runTransaction(firebase().db, async tx => {
    const ref = monthly(uid), old = await tx.get(ref), next = goal(uid, profile);
    if (!old.exists()) tx.set(ref, next);
    else if (!old.data().completed && old.data().target < next.target) tx.update(ref, { target: next.target, reward: next.reward });
  });
  const [personal, community] = await Promise.all([
    getDocs(query(collection(firebase().db, 'challenges', uid, 'entries'), orderBy('createdAt', 'desc'), limit(12))),
    getDocs(query(collection(firebase().db, 'communityChallenges'), where('endsAt', '>=', new Date().toISOString()), orderBy('endsAt'), limit(8))),
  ]);
  own(uid);
  return { personal: personal.docs.map(row => ({ ...row.data(), id: row.id }) as ReadingChallenge), community: community.docs.map(row => ({ ...row.data(), id: row.id }) as CommunityChallenge).filter(row => Date.parse(row.startsAt) <= Date.now()) };
}
export interface CommunityChallenge { id: string; title: string; description: string; targetChapters: number; reward: number; startsAt: string; endsAt: string }
export async function challengeLeaderboard(id: string) {
  const rows = await getDocs(query(collection(firebase().db, 'communityChallenges', id, 'participants'), orderBy('chapters', 'desc'), limit(10)));
  return rows.docs.map(row => ({ ...row.data(), uid: row.id }) as { uid: string; displayName: string; chapters: number });
}
/** Count each native chapter once per month; retries never increment progress twice. */
/** Resolves whether this chapter is the one that finished the series for the first time (for "You're all caught up!"). */
export async function recordChapterRead(uid: string, workId: string, chapterId: string, chapterIndex: number, chapterCount: number): Promise<{ justCompleted: boolean }> {
  own(uid);
  let justCompleted = false;
  const { db } = firebase(), user = doc(db, 'users', uid), progress = doc(user, 'seriesProgress', workId), challenge = monthly(uid);
  const displayName = await runTransaction(db, async tx => {
    const [userSnap, progressSnap, challengeSnap] = await Promise.all([tx.get(user), tx.get(progress), tx.get(challenge)]);
    own(uid);
    if (!userSnap.exists()) throw Error('Your profile is unavailable.');
    const profile = { ...userSnap.data(), uid } as UserProfile;
    const current = (challengeSnap.exists() ? challengeSnap.data() : goal(uid, profile)) as ReadingChallenge & { nativeChapters?: string[] };
    const recorded: string[] = Array.isArray(current.nativeChapters) ? current.nativeChapters : [];
    const key = `${workId}:${chapterId}`, newChapter = !recorded.includes(key);
    const target = current.completed ? current.target : Math.max(Number(current.target) || 20, hasPlatinum(profile) ? 50 : 20);
    const count = Math.max(0, Number(current.current) || 0) + (newChapter ? 1 : 0);
    tx.set(challenge, { ...current, target, reward: target === 50 ? 200 : 50, current: count, completed: current.completed || count >= target, ...(count >= target && !current.completed ? { completedAt: new Date().toISOString() } : {}), ...(newChapter ? { nativeChapters: [...recorded, key] } : {}) }, { merge: true });
    const old = progressSnap.data(), chaptersRead = Math.max(Number(old?.chaptersRead) || 0, chapterIndex + 1), completed = old?.completed || chaptersRead >= chapterCount;
    justCompleted = !old?.completed && completed;
    tx.set(progress, { chaptersRead, completed, ...(completed ? { completedAt: old?.completedAt || new Date().toISOString() } : {}) }, { merge: true });
    const updated = { ...profile, chaptersRead: (profile.chaptersRead ?? 0) + (newChapter ? 1 : 0) };
    const unlocked = achievements.filter(item => achievementUnlocked(updated, item.id)).map(item => item.id);
    tx.update(user, { chaptersRead: updated.chaptersRead, lastReadAt: new Date().toISOString(), ...(unlocked.length ? { achievements: arrayUnion(...unlocked) } : {}) });
    return profile.displayName;
  });
  // Same server-verified receipts and one-time reward claims as the web reader.
  await Promise.allSettled([
    recordCommunityChapter(uid, displayName, `${workId}:${chapterId}`),
    api('/api/coins/reading-reward', { action: 'monthly_challenge' }),
    api('/api/coins/reading-reward', { action: 'series_completion', workId }),
    api('/api/coins/daily', { action: 'streak' }),
  ]);
  return { justCompleted };
}
async function recordCommunityChapter(uid: string, displayName: string, key: string) {
  own(uid);
  const { db } = firebase(), now = new Date().toISOString();
  const active = await getDocs(query(collection(db, 'communityChallenges'), where('endsAt', '>=', now), orderBy('endsAt'), limit(8)));
  for (const challenge of active.docs) {
    if (challenge.data().startsAt > now) continue;
    const ref = doc(db, 'communityChallenges', challenge.id, 'participants', uid);
    await runTransaction(db, async tx => {
      const row = await tx.get(ref); own(uid);
      const data = row.data(), read: string[] = Array.isArray(data?.nativeChapters) ? data.nativeChapters : [];
      if (read.includes(key)) return;
      tx.set(ref, { uid, displayName, chapters: (Number(data?.chapters) || 0) + 1, nativeChapters: [...read, key] }, { merge: true });
    });
  }
}
