import { doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { firebase } from "./firebase";
export function setPresence(uid: string, online: boolean) {
  if (firebase().auth.currentUser?.uid !== uid) return Promise.resolve();
  return setDoc(
    doc(firebase().db, "onlineStatus", uid),
    { isOnline: online, lastSeen: serverTimestamp() },
    { merge: true },
  );
}
export function subscribePresence(
  uid: string,
  next: (status: { online: boolean; at: number }) => void,
) {
  return onSnapshot(
    doc(firebase().db, "onlineStatus", uid),
    (snapshot) => {
      const data = snapshot.data(),
        at = data?.lastSeen?.toMillis?.() || 0;
      next({ online: data?.isOnline === true, at });
    },
    () => next({ online: false, at: 0 }),
  );
}
