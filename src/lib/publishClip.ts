import { collection, doc, getDocs, limit, orderBy, query, runTransaction, where } from 'firebase/firestore';
import { firebase } from './firebase';
import { clipDelivery, validDraftId, type ClipDraft } from './studio';
import { cloudName } from './clipMedia';
import { isConsistentPoster, reachTierOf } from '@/shared/feedAlgorithm';
import type { RemixOf, UserProfile } from '@/shared/webTypes';

export function newClipDraft(): ClipDraft {
  const id = doc(collection(firebase().db, 'creatorFeed')).id;
  return { id, caption: '', source: null, edits: { start: 0, end: 0, cover: 0, muted: false, aspect: 'original' }, editingApp: null, updatedAt: new Date().toISOString() };
}
/** A draft ID is also its published post ID, making a retry safe after a lost response. */
export async function publishClip(uid: string, draft: ClipDraft) {
  if (!validDraftId(draft.id) || draft.caption.trim().length > 500 || !draft.source?.upload) throw Error('Finish preparing this clip before publishing.');
  return publishVideo(uid, { id: draft.id, caption: draft.caption, editingApp: draft.editingApp, delivery: clipDelivery(draft.source.upload, draft.edits, cloudName) });
}

export interface VideoPost {
  id: string;
  caption: string;
  editingApp: ClipDraft['editingApp'];
  delivery: { videoUrl: string; posterUrl: string; duration: number };
  sound?: { id: string; title: string; url: string } | null;
  /** Duet / Stitch: the post this video remixes (rules check the author allows it). */
  remixOf?: RemixOf | null;
}

/** Publishes a finished video (from Clip Studio or the video editor) as a feed post. */
export async function publishVideo(uid: string, input: VideoPost) {
  const { db, auth } = firebase();
  if (auth.currentUser?.uid !== uid) throw Error('Sign in again before publishing.');
  if (!validDraftId(input.id) || input.caption.trim().length > 500) throw Error('Finish preparing this video before publishing.');
  const delivery = input.delivery, draft = { id: input.id, caption: input.caption, editingApp: input.editingApp };
  let dates: string[] = [];
  try {
    const recent = await getDocs(query(collection(db, 'creatorFeed'), where('uid', '==', uid), orderBy('createdAt', 'desc'), limit(15)));
    dates = recent.docs.filter(row => row.data().isDraft !== true).map(row => row.data().createdAt as string);
  } catch { /* A missing history cannot grant extra algorithmic reach. */ }
  const ref = doc(db, 'creatorFeed', draft.id);
  await runTransaction(db, async tx => {
    const [existing, user] = await Promise.all([tx.get(ref), tx.get(doc(db, 'users', uid))]);
    if (existing.exists()) { if (existing.data().uid !== uid) throw Error('This draft ID is unavailable. Create a new draft.'); return; }
    if (!user.exists()) throw Error('Your profile hasn’t finished loading. Try again.');
    const profile = user.data() as UserProfile;
    if (profile.isBanned) throw Error('This account cannot publish.');
    const createdAt = new Date().toISOString();
    const post = {
      uid, displayName: profile.displayName, ...(profile.handle ? { handle: profile.handle } : {}), ...(profile.photoURL ? { photoURL: profile.photoURL } : {}),
      content: draft.caption.trim(), type: 'preview', hashtags: [...new Set((draft.caption.match(/#(\w+)/g) ?? []).map(tag => tag.slice(1).toLowerCase()))].slice(0, 10),
      mediaType: 'video' as const, videoUrl: delivery.videoUrl, videoPosterUrl: delivery.posterUrl, videoCoverUrl: delivery.posterUrl, videoDuration: delivery.duration,
      editingApp: draft.editingApp, ...(input.sound ? { soundId: input.sound.id, soundTitle: input.sound.title, soundUrl: input.sound.url } : {}), ...(input.remixOf ? { remixOf: input.remixOf } : {}), attachments: [], likes: [], commentCount: 0, viewCount: 0, watchTime: 0,
      isVerified: profile.isVerified ?? false, verifiedType: profile.verifiedType ?? null, isPublisher: profile.isPublisher ?? false, isFounder: profile.isFounder ?? false, isAdmin: profile.isAdmin ?? false, isPlatinum: profile.isPlatinum ?? false,
      isFoundingCreator: profile.foundingCreator ?? false, disableDownloads: profile.disableDownloads ?? false, authorBirthday: profile.birthday ?? null,
      isDraft: false, forYouEligible: true, boostLevel: 0 as const, createdAt,
      reachConsistent: isConsistentPoster(reachTierOf(profile), dates),
    };
    tx.set(ref, { ...post, boostExpiresAt: null, forYouScore: 0 });
  });
  return draft.id;
}
