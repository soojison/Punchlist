import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, type Firestore,
} from 'firebase/firestore';

export interface FirebaseHandles {
  auth: Auth;
  db: Firestore;
}

const env = import.meta.env;

const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};

/** Sync needs a full config, and is off under tests. */
export const isFirebaseConfigured = env.MODE !== 'test' && Boolean(config.apiKey && config.projectId && config.appId);

let handles: FirebaseHandles | null = null;

export function getFirebase(): FirebaseHandles | null {
  if (!isFirebaseConfigured) return null;
  if (!handles) {
    const app = getApps().length ? getApp() : initializeApp(config);
    handles = {
      auth: getAuth(app),
      // Offline cache keeps the PWA usable in a store aisle; writes sync when back online.
      db: initializeFirestore(app, {
        localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
        ignoreUndefinedProperties: true,
      }),
    };
  }
  return handles;
}
