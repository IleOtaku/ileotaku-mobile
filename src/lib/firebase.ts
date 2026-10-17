import { getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { firebaseConfig, firebaseReady } from './config';
let services: { auth: ReturnType<typeof getAuth>; db: ReturnType<typeof getFirestore> } | undefined;
export function firebase() {
  if (!firebaseReady) throw new Error('IleOtaku is being prepared. Please try again soon.');
  if (!services) {
    const app = getApps()[0] ?? initializeApp(firebaseConfig);
    services = { auth: getAuth(app), db: getFirestore(app) };
  }
  return services;
}
