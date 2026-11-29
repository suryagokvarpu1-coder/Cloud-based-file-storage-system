'use client';

import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import { Analytics, getAnalytics, isSupported as isAnalyticsSupported, logEvent } from 'firebase/analytics';
import { Auth, GoogleAuthProvider, getAuth, signInWithPopup } from 'firebase/auth';
import { FirebaseStorage, getDownloadURL, getStorage, ref, uploadBytesResumable } from 'firebase/storage';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

export function isFirebaseConfigured(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
}

export function getFirebaseApp(): FirebaseApp | null {
  if (!isFirebaseConfigured()) return null;
  return getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
}

export function getFirebaseAuth(): Auth | null {
  const app = getFirebaseApp();
  return app ? getAuth(app) : null;
}

export function getFirebaseStorageClient(): FirebaseStorage | null {
  const app = getFirebaseApp();
  return app ? getStorage(app) : null;
}

let analyticsInstance: Analytics | null = null;
let analyticsInitAttempted = false;

export async function initFirebaseAnalytics(): Promise<Analytics | null> {
  if (typeof window === 'undefined' || analyticsInitAttempted) return analyticsInstance;
  analyticsInitAttempted = true;
  const app = getFirebaseApp();
  if (!app || !firebaseConfig.measurementId) return null;
  try {
    if (await isAnalyticsSupported()) {
      analyticsInstance = getAnalytics(app);
    }
  } catch {
    analyticsInstance = null;
  }
  return analyticsInstance;
}

export async function trackFirebaseEvent(eventName: string, params?: Record<string, string | number | boolean>) {
  const analytics = await initFirebaseAnalytics();
  if (analytics) {
    try {
      logEvent(analytics, eventName, params);
    } catch {
      // Ignore analytics errors in ad-blocked browsers
    }
  }
}

export async function signInWithGooglePopup(): Promise<string> {
  const auth = getFirebaseAuth();
  if (!auth) {
    throw new Error('Firebase is not configured. Check NEXT_PUBLIC_FIREBASE_* environment variables.');
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const credential = await signInWithPopup(auth, provider);
  return credential.user.getIdToken();
}

export function uploadToFirebaseStorage(
  path: string,
  file: File,
  onProgress?: (pct: number) => void,
): Promise<{ storagePath: string; downloadUrl: string }> {
  return new Promise((resolve, reject) => {
    const storage = getFirebaseStorageClient();
    if (!storage) {
      reject(new Error('Firebase Storage is not configured'));
      return;
    }
    const storageRef = ref(storage, path);
    const task = uploadBytesResumable(storageRef, file, { contentType: file.type || 'application/octet-stream' });
    task.on(
      'state_changed',
      (snap) => {
        if (onProgress && snap.totalBytes > 0) {
          onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
        }
      },
      (err) => reject(err),
      async () => {
        const downloadUrl = await getDownloadURL(task.snapshot.ref);
        resolve({ storagePath: path, downloadUrl });
      },
    );
  });
}
