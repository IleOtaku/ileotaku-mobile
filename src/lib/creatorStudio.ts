import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  orderBy,
  query,
  runTransaction,
  where,
} from 'firebase/firestore';
import { firebase } from './firebase';
import { createNotification, notifySeriesSubscribers } from './notifications';
import { effectiveCreatorChapterPrice } from '@/shared/chapterPricing';
import {
  NotificationType,
  type ChapterDraft,
  type CreatorWork,
  type PublishedSeries,
  type PublishedChapter,
  type UserProfile,
} from '@/shared/webTypes';
export async function creatorWorks(uid: string) {
  const snapshot = await getDocs(
    query(
      collection(firebase().db, 'creatorWorks'),
      where('creatorId', '==', uid),
    ),
  );
  return snapshot.docs
    .map((row) => ({ ...row.data(), id: row.id }) as CreatorWork)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
export function creatorCanPublish(
  profile: UserProfile | null,
  now = Date.now(),
) {
  return (
    !!profile &&
    !profile.isBanned &&
    !profile.creatorAccessRevoked &&
    !(Date.parse(profile.suspendedUntil ?? '') > now) &&
    (profile.isCreator || profile.isPublisher || profile.isAdmin === true)
  );
}
export async function submitCreatorWork(
  uid: string,
  id: string,
  input: {
    title: string;
    description: string;
    coverURL: string;
    genres: string[];
    format: 'prose' | 'manga';
  },
) {
  if (
    !input.title.trim() ||
    input.title.length > 120 ||
    input.description.trim().length < 30 ||
    input.description.length > 3000 ||
    !input.coverURL.startsWith('https://') ||
    !input.genres.length
  )
    throw Error(
      'Add a title, a cover, a description of at least 30 characters, and a genre.',
    );
  const { db, auth } = firebase();
  if (auth.currentUser?.uid !== uid)
    throw Error('Sign in again to submit your work.');
  await runTransaction(db, async (tx) => {
    const ref = doc(db, 'creatorWorks', id),
      [existing, user] = await Promise.all([
        tx.get(ref),
        tx.get(doc(db, 'users', uid)),
      ]);
    if (existing.exists()) {
      if (existing.data().creatorId !== uid)
        throw Error('This draft is unavailable.');
      return;
    }
    if (!user.exists() || !creatorCanPublish(user.data() as UserProfile))
      throw Error('Activate creator access before submitting your work.');
    const now = new Date().toISOString();
    tx.set(ref, {
      ...input,
      title: input.title.trim(),
      description: input.description.trim(),
      creatorId: uid,
      status: 'pending',
      views: 0,
      earnings: 0,
      chapterCount: 0,
      language: 'English',
      contentRating: 'PG-13',
      createdAt: now,
      updatedAt: now,
    });
  });
}
export async function writingRoom(workId: string, uid: string) {
  const { db } = firebase();
  const work = await getDoc(doc(db, 'creatorWorks', workId));
  if (
    !work.exists() ||
    (work.data().creatorId !== uid &&
      !(await getDoc(doc(db, 'users', uid))).data()?.isAdmin)
  )
    throw Error('This writing room isn’t available to this account.');
  const [drafts, published, chapters] = await Promise.all([
    getDocs(
      query(
        collection(db, 'series', workId, 'draftChapters'),
        orderBy('savedAt', 'desc'),
      ),
    ),
    getDoc(doc(db, 'publishedSeries', workId)),
    work.data().status === 'published' ? getDocs(query(collection(db, 'series', workId, 'chapters'), orderBy('chapterNumber', 'asc'))) : Promise.resolve(null),
  ]);
  return {
    work: { ...work.data(), id: work.id } as CreatorWork,
    drafts: drafts.docs.map(
      (row) => ({ ...row.data(), id: row.id }) as ChapterDraft,
    ),
    chapters: chapters?.docs.map(row => ({ ...row.data(), id: row.id }) as PublishedChapter) ?? [],
    published: published.exists()
      ? ({ ...published.data(), id: published.id } as PublishedSeries)
      : null,
  };
}
export interface ChapterInput {
  chapterNumber: number;
  title: string;
  content?: string;
  images: string[];
  coinPrice: number;
}
function validateChapter(input: ChapterInput, publishing = false) {
  if (
    !Number.isInteger(input.chapterNumber) ||
    input.chapterNumber < 1 ||
    input.chapterNumber > 10000 ||
    !input.title.trim() ||
    input.title.length > 150 ||
    (input.content?.length ?? 0) > 200000 ||
    input.images.length > 100
  )
    throw Error(
      'Add a chapter title and valid chapter number. Text can contain up to 200,000 characters.',
    );
  if (publishing && !input.content?.trim() && !input.images.length)
    throw Error('Add your chapter text or comic pages before publishing.');
}
export async function saveWritingDraft(
  uid: string,
  workId: string,
  id: string,
  input: ChapterInput,
) {
  validateChapter(input);
  const { db, auth } = firebase();
  if (auth.currentUser?.uid !== uid)
    throw Error('Sign in again to save this chapter.');
  await runTransaction(db, async (tx) => {
    const [work, user] = await Promise.all([
      tx.get(doc(db, 'creatorWorks', workId)),
      tx.get(doc(db, 'users', uid)),
    ]);
    if (
      !work.exists() ||
      work.data().creatorId !== uid ||
      !user.exists() ||
      !creatorCanPublish(user.data() as UserProfile)
    )
      throw Error('This writing room is unavailable.');
    const words =
      input.content?.trim().split(/\s+/).filter(Boolean).length ?? 0;
    tx.set(doc(db, 'series', workId, 'draftChapters', id), {
      ...input,
      coinPrice: effectiveCreatorChapterPrice(
        input.chapterNumber,
        input.coinPrice,
        user.data(),
      ),
      savedAt: new Date().toISOString(),
      ...(input.content !== undefined
        ? {
            wordCount: words,
            estimatedReadTime: Math.max(1, Math.round(words / 200)),
          }
        : {}),
    });
  });
}
export async function publishWritingDraft(
  uid: string,
  workId: string,
  id: string,
  input: ChapterInput,
) {
  validateChapter(input, true);
  const { db, auth } = firebase();
  if (auth.currentUser?.uid !== uid)
    throw Error('Sign in again before publishing.');
  const chapter = doc(db, 'series', workId, 'chapters', id),
    summary = doc(db, 'publishedSeries', workId),
    account = doc(db, 'users', uid),
    submission = doc(db, 'creatorWorks', workId);
  const published = await runTransaction(db, async (tx) => {
    const [existing, series, user, work] = await Promise.all([
      tx.get(chapter),
      tx.get(summary),
      tx.get(account),
      tx.get(submission),
    ]);
    if (existing.exists()) return null;
    if (
      !series.exists() ||
      series.data().authorId !== uid ||
      !user.exists() ||
      !creatorCanPublish(user.data() as UserProfile) ||
      !work.exists() ||
      work.data().status !== 'published'
    )
      throw Error('Your work needs approval before chapters can be published.');
    const words =
      input.content?.trim().split(/\s+/).filter(Boolean).length ?? 0;
    tx.set(chapter, {
      ...input,
      coinPrice: effectiveCreatorChapterPrice(
        input.chapterNumber,
        input.coinPrice,
        user.data(),
      ),
      status: 'published',
      publishedAt: new Date().toISOString(),
      ...(input.content !== undefined
        ? {
            wordCount: words,
            estimatedReadTime: Math.max(1, Math.round(words / 200)),
          }
        : {}),
    });
    tx.update(summary, {
      chapterCount: increment(1),
      ...(words ? { totalWordCount: increment(words) } : {}),
    });
    tx.update(submission, {
      chapterCount: increment(1),
      updatedAt: new Date().toISOString(),
    });
    tx.delete(doc(db, 'series', workId, 'draftChapters', id));
    return {
      series: series.data() as PublishedSeries,
      author: user.data() as UserProfile,
    };
  });
  if (published) {
    const followers = new Set(published.author.followers ?? []),
      title = `Chapter ${input.chapterNumber}: ${input.title}`;
    void Promise.all(
      [...followers].map((uid) =>
        createNotification(
          uid,
          NotificationType.NEW_CHAPTER,
          'New chapter!',
          `${published.series.title} — ${title}`,
          `/manga/${workId}`,
          published.series.coverImage,
        ).catch(() => {}),
      ),
    );
    void notifySeriesSubscribers(
      workId,
      published.series.title,
      title,
      published.series.coverImage,
      followers,
    );
  }
}

/** Edit a live chapter in place; never create a duplicate or increase chapterCount. */
export async function updateWritingChapter(uid: string, workId: string, id: string, input: ChapterInput) {
  validateChapter(input, true);
  const { db, auth } = firebase();
  if (auth.currentUser?.uid !== uid) throw Error('Sign in again before saving.');
  await runTransaction(db, async tx => {
    const ref = doc(db, 'series', workId, 'chapters', id), summary = doc(db, 'publishedSeries', workId);
    const [chapter, series, work, user] = await Promise.all([tx.get(ref), tx.get(summary), tx.get(doc(db, 'creatorWorks', workId)), tx.get(doc(db, 'users', uid))]);
    if (!chapter.exists() || !series.exists() || series.data().authorId !== uid || !work.exists() || work.data().creatorId !== uid || !user.exists() || !creatorCanPublish(user.data() as UserProfile)) throw Error('This chapter is unavailable to edit.');
    const words = input.content?.trim().split(/\s+/).filter(Boolean).length ?? 0;
    tx.update(ref, { ...input, coinPrice: effectiveCreatorChapterPrice(input.chapterNumber, input.coinPrice, user.data()), ...(input.content !== undefined ? { wordCount: words, estimatedReadTime: Math.max(1, Math.round(words / 200)) } : {}) });
    if (input.content !== undefined) tx.update(summary, { totalWordCount: increment(words - (chapter.data().wordCount ?? 0)) });
    tx.update(doc(db, 'creatorWorks', workId), { updatedAt: new Date().toISOString() });
  });
}
