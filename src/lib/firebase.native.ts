import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApps, initializeApp } from 'firebase/app';
import { getAuth, initializeAuth, type Auth } from 'firebase/auth';
// Firebase's shared declarations omit this documented React Native runtime export.
// @ts-expect-error -- selected by Metro's react-native condition, not the web declaration.
import { getReactNativePersistence } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { firebaseConfig, firebaseReady } from './config';

let services: { auth: Auth; db: ReturnType<typeof getFirestore> } | undefined;
export function firebase() {
  if (!firebaseReady) throw new Error('IleOtaku is being prepared. Please try again soon.');
  if (!services) {
    const app = getApps()[0] ?? initializeApp(firebaseConfig);
    let auth: Auth;
    {
      try { auth = initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) }); }
      catch (error) {
        if ((error as { code?: string }).code !== 'auth/already-initialized') throw error;
        auth = getAuth(app);
      }
    }
    services = { auth, db: getFirestore(app) };
  }
  return services;
}
