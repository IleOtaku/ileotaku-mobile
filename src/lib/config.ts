// Public client identifiers already shipped by ileotaku.com. Authority stays in Firebase rules and server APIs.
import production from '../../config/firebase.public.json';
import { canonicalApiOrigin } from './apiOrigin';
export const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || production.apiKey,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || production.authDomain,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || production.projectId,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET || production.storageBucket,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || production.messagingSenderId,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || production.appId,
};
export const firebaseReady = Object.values(firebaseConfig).every(Boolean);
export const API_ORIGIN = canonicalApiOrigin(process.env.EXPO_PUBLIC_API_ORIGIN);
