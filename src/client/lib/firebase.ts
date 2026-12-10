import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';

export interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
  measurementId?: string;
}

const STORAGE_KEY = 'aegis_swarm_firebase_config_v1';

export function getEnvFirebaseConfig(): FirebaseClientConfig | null {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY;
  const authDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN;
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
  const appId = import.meta.env.VITE_FIREBASE_APP_ID;

  if (!apiKey || !authDomain || !projectId || !appId) {
    return null;
  }

  return {
    apiKey,
    authDomain,
    projectId,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
    appId,
    measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || '',
  };
}

export function getStoredFirebaseConfig(): FirebaseClientConfig | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Record<keyof FirebaseClientConfig, unknown>>;
    if (
      typeof parsed.apiKey !== 'string' ||
      !parsed.apiKey ||
      typeof parsed.authDomain !== 'string' ||
      !parsed.authDomain ||
      typeof parsed.projectId !== 'string' ||
      !parsed.projectId ||
      typeof parsed.appId !== 'string' ||
      !parsed.appId
    ) {
      return null;
    }
    return {
      apiKey: parsed.apiKey,
      authDomain: parsed.authDomain,
      projectId: parsed.projectId,
      storageBucket: typeof parsed.storageBucket === 'string' ? parsed.storageBucket : '',
      messagingSenderId: typeof parsed.messagingSenderId === 'string' ? parsed.messagingSenderId : '',
      appId: parsed.appId,
    };
  } catch {
    return null;
  }
}

export function saveStoredFirebaseConfig(config: FirebaseClientConfig): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
}

export function clearStoredFirebaseConfig(): void {
  localStorage.removeItem(STORAGE_KEY);
}

/**
 * Parses either raw JSON or a JS `const firebaseConfig = { ... };` snippet copied
 * directly from the Firebase Console.
 */
export function parseFirebaseConfigSnippet(input: string): FirebaseClientConfig | null {
  const keys = [
    'apiKey',
    'authDomain',
    'projectId',
    'storageBucket',
    'messagingSenderId',
    'appId',
  ] as const;

  const extracted: Record<string, string> = {};
  for (const key of keys) {
    const match = input.match(new RegExp(`["']?${key}["']?\\s*:\\s*["']([^"']+)["']`));
    if (match?.[1]) {
      extracted[key] = match[1].trim();
    }
  }

  if (!extracted.apiKey || !extracted.authDomain || !extracted.projectId || !extracted.appId) {
    return null;
  }

  return {
    apiKey: extracted.apiKey,
    authDomain: extracted.authDomain,
    projectId: extracted.projectId,
    storageBucket: extracted.storageBucket ?? '',
    messagingSenderId: extracted.messagingSenderId ?? '',
    appId: extracted.appId,
  };
}

export function getFirebaseAuthInstance(config: FirebaseClientConfig): {
  app: FirebaseApp;
  auth: Auth;
} {
  const existing = getApps().find((a) => a.options.projectId === config.projectId);
  const app = existing ?? (getApps().length === 0 ? initializeApp(config) : getApp());
  const auth = getAuth(app);
  return { app, auth };
}

export async function signInWithGoogle(auth: Auth): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function signInWithEmail(auth: Auth, email: string, password: string): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return cred.user;
}

export async function registerWithEmail(auth: Auth, email: string, password: string): Promise<User> {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  return cred.user;
}

export async function logoutFirebase(auth: Auth): Promise<void> {
  await signOut(auth);
}

export function subscribeAuthState(auth: Auth, cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export function formatFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  const currentHost = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
  if (code === 'auth/popup-closed-by-user') return 'Google sign-in popup was closed before completion.';
  if (code === 'auth/popup-blocked') return 'Browser blocked the Google sign-in popup. Please allow popups for this origin.';
  if (code === 'auth/unauthorized-domain') {
    return `Domain "${currentHost}" is not authorized in Firebase Console -> Authentication -> Settings -> Authorized domains.`;
  }
  if (code === 'auth/operation-not-allowed') return 'Google Sign-In provider is not enabled in Firebase Console -> Authentication -> Sign-in method.';
  if (code === 'auth/invalid-api-key') return 'Invalid Firebase API key. Check your Firebase project configuration.';
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Invalid email or password.';
  }
  return err instanceof Error ? err.message : 'Authentication failed.';
}
