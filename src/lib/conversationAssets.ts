import {
  collection,
  documentId,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { firebase } from "./firebase";
import { messageVisible } from "./messagePresentation";
import { safeMediaUrl } from "./policy";
import type { DMMessage } from "@/shared/webTypes";
export type AssetKind = "Media" | "Voice" | "Files" | "Kept" | "Links";
export async function conversationAssets(
  id: string,
  uid: string,
  kind: AssetKind,
  cursor?: QueryDocumentSnapshot,
) {
  if (firebase().auth.currentUser?.uid !== uid)
    throw Error("Sign in again to view this conversation.");
  const items: DMMessage[] = [];
  let next = cursor;
  for (;;) {
    const snapshot = await getDocs(
      query(
        collection(firebase().db, "conversations", id, "messages"),
        orderBy("createdAt", "desc"),
        orderBy(documentId(), "desc"),
        ...(next ? [startAfter(next)] : []),
        limit(100),
      ),
    );
    if (firebase().auth.currentUser?.uid !== uid)
      throw Error("Your account changed. Reopen this conversation.");
    for (const row of snapshot.docs) {
      next = row;
      const message = { ...row.data(), id: row.id } as DMMessage;
      if (
        !messageVisible(message, uid) ||
        message.isDeleted ||
        message.viewSettings ||
        message.privateMedia?.length
      )
        continue;
      const match =
        kind === "Media"
          ? ["image", "video", "gif"].includes(message.mediaType || "")
          : kind === "Voice"
            ? message.mediaType === "voice"
            : kind === "Files"
              ? message.mediaType === "file"
              : kind === "Kept"
                ? message.isKept
                : /(?:https?:\/\/|www\.)\S+/i.test(message.text);
      if (!match) continue;
      if (kind === "Media" && message.mediaType === "image")
        (message.mediaUrls?.length
          ? message.mediaUrls
          : [message.mediaUrl]
        ).forEach((url, index) => {
          if (safeMediaUrl(url))
            items.push({
              ...message,
              id: `${message.id}:${index}`,
              mediaUrl: url,
              mediaUrls: [url!],
            });
        });
      else items.push(message);
      if (items.length >= 30) return { items, cursor: next, hasMore: true };
    }
    if (snapshot.size < 100) return { items, cursor: next, hasMore: false };
  }
}
