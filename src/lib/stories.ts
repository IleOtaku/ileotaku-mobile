import { hasPlatinum } from '@/lib/accountPreferences';
import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  updateDoc,
  where,
} from "firebase/firestore";
import { firebase } from "./firebase";
import {
  uploadMessageAttachment,
  type MessageAttachment,
} from "./messageMedia";
import type { Story } from "@/shared/webTypes";
export const STORY_DURATIONS = [
  { label: "5 min", ms: 300000 },
  { label: "1 hour", ms: 3600000 },
  { label: "6 hours", ms: 21600000 },
  { label: "12 hours", ms: 43200000 },
  { label: "24 hours", ms: 86400000 },
  { label: "2 days", ms: 172800000 },
  { label: "5 days", ms: 432000000 },
];
export function liveStories(
  stories: Story[],
  blocked: Set<string> = new Set(),
  now = Date.now(),
) {
  return stories
    .filter(
      (story) => !blocked.has(story.uid) && Date.parse(story.expiresAt) > now,
    )
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
export function subscribeStories(
  next: (stories: Story[]) => void,
  error: (error: Error) => void,
) {
  return onSnapshot(
    query(
      collection(firebase().db, "stories"),
      where("expiresAt", ">", new Date().toISOString()),
    ),
    (snapshot) =>
      next(
        snapshot.docs.map((row) => ({ ...row.data(), id: row.id }) as Story),
      ),
    error,
  );
}
export async function createNativeStory(
  uid: string,
  id: string,
  content: {
    text: string;
    color: string;
    duration: number;
    attachment?: MessageAttachment;
  },
  signal: AbortSignal,
  progress: (value: number) => void,
) {
  const { db, auth } = firebase();
  if (auth.currentUser?.uid !== uid)
    throw Error("Sign in again to publish your story.");
  const profile = (await getDoc(doc(db, "users", uid))).data();
  if (
    !profile ||
    profile.isBanned ||
    Date.parse(profile.suspendedUntil || "") > Date.now()
  )
    throw Error("Stories are unavailable for this account right now.");
  const existing = await getDoc(doc(db, "stories", id));
  if (existing.exists()) {
    if (existing.data().uid !== uid)
      throw Error("This draft belongs to another account.");
    return id;
  }
  const own = await getDocs(
    query(collection(db, "stories"), where("uid", "==", uid)),
  );
  if (
    liveStories(own.docs.map((row) => ({ ...row.data(), id: row.id }) as Story))
      .length >= 10
  )
    throw Error(
      "You have ten active stories. Remove one before adding another.",
    );
  const text = content.text.trim();
  if (!content.attachment && (!text || text.length > 1500))
    throw Error("Write a story of up to 1,500 characters.");
  if (content.attachment && text.length > 200)
    throw Error("Captions can be up to 200 characters.");
  const media = content.attachment;
  if (media && !["image", "video"].includes(media.kind))
    throw Error("Choose a photo or video for your story.");
  if (
    media?.kind === "video" &&
    (!Number.isFinite(media.duration) ||
      media.duration! <= 0 ||
      media.duration! > (hasPlatinum(profile) ? 90 : 30))
  )
    throw Error(
      `Choose a video up to ${hasPlatinum(profile) ? 90 : 30} seconds.`,
    );
  const duration =
    hasPlatinum(profile) &&
    STORY_DURATIONS.some((option) => option.ms === content.duration)
      ? content.duration
      : 86400000;
  const uploaded = media
    ? await uploadMessageAttachment(
        uid,
        "stories",
        media,
        false,
        signal,
        progress,
      )
    : undefined;
  signal.throwIfAborted();
  if (auth.currentUser?.uid !== uid)
    throw Error("Your account changed. Reopen this draft.");
  const now = Date.now(),
    story = {
      uid,
      displayName: profile.displayName || "Reader",
      ...(profile.photoURL ? { photoURL: profile.photoURL } : {}),
      isFounder: !!profile.isFounder,
      isAdmin: !!profile.isAdmin,
      isVerified: !!profile.isVerified,
      verifiedType: profile.verifiedType || null,
      mediaType: media?.kind || "text",
      mediaUrl: uploaded?.mediaUrl || "",
      ...(media
        ? text
          ? { caption: text }
          : {}
        : {
            textContent: text,
            backgroundColor: /^#[0-9a-f]{6}$/i.test(content.color)
              ? content.color
              : "#40331d",
            duration: 7000,
          }),
      expiresAt: new Date(now + duration).toISOString(),
      viewedBy: [],
      createdAt: new Date(now).toISOString(),
    };
  const ref = doc(db, "stories", id);
  await runTransaction(db, async (tx) => {
    const current = await tx.get(ref);
    if (current.exists()) {
      if (current.data().uid !== uid)
        throw Error("This draft belongs to another account.");
      return;
    }
    tx.set(ref, story);
  });
  return id;
}
export async function viewStory(id: string, uid: string) {
  if (firebase().auth.currentUser?.uid !== uid) return;
  await updateDoc(doc(firebase().db, "stories", id), {
    viewedBy: arrayUnion(uid),
  });
}
export async function deleteStory(id: string, uid: string) {
  const ref = doc(firebase().db, "stories", id),
    snapshot = await getDoc(ref);
  if (firebase().auth.currentUser?.uid !== uid || snapshot.data()?.uid !== uid)
    throw Error("You can only remove your own story.");
  await deleteDoc(ref);
}
