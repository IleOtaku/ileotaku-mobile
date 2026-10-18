import { firebase } from './firebase';
/** Shared Firestore contracts, initialized by the same persisted native Firebase session. */
export const { auth, db } = firebase();
