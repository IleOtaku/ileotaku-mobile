import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter } from 'react-native';
import {
  addDoc,
  collection,
  doc,
  documentId,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  startAfter,
  where,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { firebase } from './firebase';
import { api } from './api';
import { normalizePost, blockedAuthors } from './social';
import { isPublicContent } from './policy';
import { calculateForYouScore } from '@/shared/forYouScore';
import { isConsistentPoster, reachTierOf } from '@/shared/feedAlgorithm';
import type { CreatorPost, ReportReason, UserProfile } from '@/shared/webTypes';
export const FEED_HIDDEN = 'ileotaku:feed-hidden';
export async function hiddenFeedPosts(uid: string) {
  try {
    const ids: unknown = JSON.parse(
      (await AsyncStorage.getItem(`ileotaku:hidden-feed:${uid}`)) || '[]',
    );
    return new Set(
      Array.isArray(ids)
        ? ids.filter((id): id is string => typeof id === 'string')
        : [],
    );
  } catch {
    return new Set<string>();
  }
}
export async function hideFeedPost(uid: string, postId: string) {
  const ids = await hiddenFeedPosts(uid);
  ids.add(postId);
  await AsyncStorage.setItem(
    `ileotaku:hidden-feed:${uid}`,
    JSON.stringify([...ids].slice(-500)),
  );
  DeviceEventEmitter.emit(FEED_HIDDEN, uid);
}
export function votePoll(postId: string, optionIndex: number) {
  return api('/api/feed/vote', { postId, optionIndex });
}
export async function reportFeedPost(
  profile: UserProfile,
  post: CreatorPost,
  reason: ReportReason,
  details: string,
) {
  if (firebase().auth.currentUser?.uid !== profile.uid)
    throw Error('Sign in again before reporting.');
  await addDoc(collection(firebase().db, 'reports'), {
    reporterId: profile.uid,
    reporterName: profile.displayName,
    reporterIsPlatinum: profile.isPlatinum ?? false,
    targetType: 'post',
    targetId: post.id,
    targetUserId: post.uid,
    reason,
    ...(details.trim() ? { details: details.trim().slice(0, 1500) } : {}),
    status: 'pending',
    createdAt: new Date().toISOString(),
  });
}
export async function editFeedPost(uid: string, id: string, content: string) {
  if (!content.trim() || content.trim().length > 500)
    throw Error('Use between 1 and 500 characters.');
  const ref = doc(firebase().db, 'creatorFeed', id);
  await runTransaction(firebase().db, async (tx) => {
    const snap = await tx.get(ref);
    if (
      !snap.exists() ||
      snap.data().uid !== uid ||
      firebase().auth.currentUser?.uid !== uid
    )
      throw Error('Only the author can edit this post.');
    tx.update(ref, {
      content: content.trim(),
      hashtags: [
        ...new Set(
          (content.match(/#[\p{L}\p{N}_]+/gu) || []).map((tag) =>
            tag.slice(1).toLowerCase(),
          ),
        ),
      ].slice(0, 10),
      editedAt: new Date().toISOString(),
    });
  });
}
export async function removeFeedPost(uid: string, id: string, admin = false) {
  const ref = doc(firebase().db, 'creatorFeed', id);
  await runTransaction(firebase().db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    if (
      firebase().auth.currentUser?.uid !== uid ||
      (snap.data().uid !== uid && !admin)
    )
      throw Error('You can’t remove this post.');
    tx.delete(ref);
  });
}
export async function searchFeed(
  term: string,
  profile: UserProfile | null,
  signal?: AbortSignal,
) {
  const needle = term.trim().toLocaleLowerCase().replace(/^#/, '');
  if (!needle) return [];
  const found: CreatorPost[] = [];
  let cursor: QueryDocumentSnapshot | undefined;
  for (;;) {
    signal?.throwIfAborted();
    const base = query(
      collection(firebase().db, 'creatorFeed'),
      orderBy(documentId()),
      limit(100),
    );
    const page = await getDocs(cursor ? query(base, startAfter(cursor)) : base);
    for (const row of page.docs) {
      const post = normalizePost(row.data() as CreatorPost, row.id);
      if (
        isPublicContent(post, profile?.isAdult) &&
        `${post.content} ${post.displayName} ${post.handle || ''} ${post.hashtags?.join(' ') || ''}`
          .toLocaleLowerCase()
          .includes(needle)
      )
        found.push(post);
    }
    if (page.size < 100) break;
    cursor = page.docs.at(-1);
  }
  const blocked = await blockedAuthors(
    profile?.uid,
    found.map((post) => post.uid),
  );
  return found
    .filter((post) => !blocked.has(post.uid))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
export interface MomentDraft {
  id: string;
  content: string;
  type: 'update' | 'fanart' | 'poll';
  images: string[];
  options: string[];
  pollHours: number;
  taggedSeriesId?: string;
}
export async function publishMoment(uid: string, draft: MomentDraft) {
  if (firebase().auth.currentUser?.uid !== uid)
    throw Error('Sign in again to publish.');
  const content = draft.content.trim();
  if (draft.taggedSeriesId && (draft.type !== 'fanart' || !/^[\w-]{1,160}$/.test(draft.taggedSeriesId))) throw Error('Choose a valid story for this fan art.');
  if (draft.type === 'fanart' && !draft.images.length) throw Error('Add your artwork before publishing.');
  if (!content || content.length > 500 || draft.images.length > 4)
    throw Error('Add a caption of up to 500 characters and up to four images.');
  if (
    draft.type === 'poll' &&
    (draft.options.length < 2 ||
      draft.options.length > 4 ||
      draft.options.some(
        (option) => !option.trim() || option.trim().length > 80,
      ) ||
      new Set(draft.options.map((option) => option.trim().toLowerCase()))
        .size !== draft.options.length)
  )
    throw Error(
      'Use two to four different poll options, up to 80 characters each.',
    );
  const { db } = firebase(),
    ref = doc(db, 'creatorFeed', draft.id);
  const history = await getDocs(
    query(
      collection(db, 'creatorFeed'),
      where('uid', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(15),
    ),
  );
  const dates = history.docs
    .filter((row) => row.data().uid === uid && !row.data().isDraft)
    .map((row) => row.data().createdAt as string);
  await runTransaction(db, async (tx) => {
    const [existing, account] = await Promise.all([
      tx.get(ref),
      tx.get(doc(db, 'users', uid)),
    ]);
    if (existing.exists()) {
      if (existing.data().uid !== uid)
        throw Error('This draft is unavailable.');
      return;
    }
    if (!account.exists()) throw Error('Your account hasn’t finished loading.');
    const profile = account.data() as UserProfile;
    const tagged = draft.taggedSeriesId ? await tx.get(doc(db, 'publishedSeries', draft.taggedSeriesId)) : null;
    if (tagged && (!tagged.exists() || !isPublicContent(tagged.data(), profile.isAdult))) throw Error('That story is unavailable for fan art.');
    if (
      profile.isBanned ||
      Date.parse(profile.suspendedUntil ?? '') > Date.now()
    )
      throw Error('This account cannot publish right now.');
    const createdAt = new Date().toISOString(),
      post = {
        uid,
        displayName: profile.displayName,
        handle: profile.handle || '',
        photoURL: profile.photoURL || '',
        content,
        type: draft.type,
        ...(tagged ? { taggedSeriesId: tagged.id, taggedSeriesTitle: String(tagged.data()!.title), isFeaturedFanArt: false } : {}),
        attachments: draft.images,
        mediaType: draft.images.length ? ('image' as const) : ('none' as const),
        hashtags: [
          ...new Set(
            (content.match(/#[\p{L}\p{N}_]+/gu) || []).map((tag) =>
              tag.slice(1).toLowerCase(),
            ),
          ),
        ].slice(0, 10),
        likes: [],
        commentCount: 0,
        viewCount: 0,
        watchTime: 0,
        isVerified: profile.isVerified ?? false,
        verifiedType: profile.verifiedType ?? null,
        isFounder: profile.isFounder ?? false,
        isAdmin: profile.isAdmin ?? false,
        isPublisher: profile.isPublisher ?? false,
        isPlatinum: profile.isPlatinum ?? false,
        disableDownloads: profile.disableDownloads ?? false,
        isDraft: false,
        boostLevel: 0 as const,
        forYouEligible: true,
        reachConsistent: isConsistentPoster(reachTierOf(profile), dates),
        createdAt,
        ...(draft.type === 'poll'
          ? {
              options: draft.options.map((text) => ({
                text: text.trim(),
                votes: 0,
                votedBy: [],
              })),
              expiresAt: new Date(
                Date.now() +
                  Math.max(1, Math.min(168, draft.pollHours)) * 3600000,
              ).toISOString(),
            }
          : {}),
      };
    tx.set(ref, { ...post, forYouScore: calculateForYouScore(post) });
  });
  return draft.id;
}
