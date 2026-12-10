import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  type FirebaseClientConfig,
  formatFirebaseAuthError,
  getEnvFirebaseConfig,
  getFirebaseAuthInstance,
  getStoredFirebaseConfig,
  logoutFirebase,
  registerWithEmail,
  signInWithEmail,
  signInWithGoogle,
  subscribeAuthState,
} from '../lib/firebase.js';
import {
  type GoogleOAuthSession,
  clearGoogleOAuthSession,
  decodeGoogleCredential,
  getEnvGoogleClientId,
  getSavedGoogleOAuthSession,
  sanitizeHttpsUrl,
  saveGoogleOAuthSession,
} from '../lib/googleAuth.js';
import type { OperatorSession } from '../components/TopBar.js';

interface AuthServerConfigResponse {
  configured: boolean;
  googleClientId: string | null;
  requireAuth: boolean;
  clientConfig: FirebaseClientConfig | null;
}

function isJsonResponse(res: Response): boolean {
  return res.ok && (res.headers.get('content-type')?.includes('application/json') ?? false);
}

/**
 * Manages Firebase, Google OAuth, and local demo operator authentication state.
 */
export function useOperatorAuth() {
  const [firebaseConfig, setFirebaseConfig] = useState<FirebaseClientConfig | null>(
    () => getEnvFirebaseConfig() ?? getStoredFirebaseConfig(),
  );
  const [googleClientId, setGoogleClientId] = useState<string | null>(() => getEnvGoogleClientId());
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [googleOAuth, setGoogleOAuth] = useState<GoogleOAuthSession | null>(() =>
    getSavedGoogleOAuthSession(),
  );
  const [demoOperator, setDemoOperator] = useState<OperatorSession | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/config')
      .then((r) => (isJsonResponse(r) ? r.json() : null))
      .then((data: AuthServerConfigResponse | null) => {
        if (!active || !data) return;
        setFirebaseConfig((prev) => prev ?? data.clientConfig);
        setGoogleClientId((prev) => prev ?? data.googleClientId);
      })
      .catch(() => {
        // Static deployments without a backend API fall back to client env config
      })
      .finally(() => {
        if (active && !firebaseConfig) setAuthReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!firebaseConfig) {
      setFirebaseUser(null);
      setAuthReady(true);
      return;
    }

    try {
      const { auth } = getFirebaseAuthInstance(firebaseConfig);
      const unsub = subscribeAuthState(auth, (user) => {
        setFirebaseUser(user);
        setAuthReady(true);
        if (user) {
          setDemoOperator(null);
          setAuthError(null);
        }
      });
      return () => unsub();
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err));
      setAuthReady(true);
    }
  }, [firebaseConfig]);

  const operator: OperatorSession | null = useMemo(() => {
    if (firebaseUser) {
      return {
        mode: 'firebase',
        name: firebaseUser.displayName || firebaseUser.email || 'Google Operator',
        email: firebaseUser.email,
        photoUrl: sanitizeHttpsUrl(firebaseUser.photoURL),
      };
    }
    if (googleOAuth) {
      return {
        mode: 'firebase',
        name: googleOAuth.name,
        email: googleOAuth.email,
        photoUrl: sanitizeHttpsUrl(googleOAuth.picture),
      };
    }
    return demoOperator;
  }, [firebaseUser, googleOAuth, demoOperator]);

  const authedFetch = useCallback(
    async (input: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      if (firebaseUser && firebaseConfig) {
        const token = await firebaseUser.getIdToken();
        headers.set('Authorization', `Bearer ${token}`);
        headers.set('X-Auth-Provider', 'firebase');
        headers.set('X-Firebase-Project-Id', firebaseConfig.projectId);
      } else if (googleOAuth) {
        headers.set('Authorization', `Bearer ${googleOAuth.idToken}`);
        headers.set('X-Auth-Provider', 'google-oauth');
      } else if (demoOperator) {
        headers.set('X-Operator-Name', demoOperator.name);
      }
      return fetch(input, { ...init, headers });
    },
    [firebaseUser, firebaseConfig, googleOAuth, demoOperator],
  );

  const handleGoogleCredential = useCallback(async (idToken: string) => {
    const decoded = decodeGoogleCredential(idToken);
    if (!decoded) {
      setAuthError('Received an invalid or expired Google ID token.');
      return;
    }
    saveGoogleOAuthSession(decoded);
    setGoogleOAuth(decoded);
    setDemoOperator(null);
    setAuthError(null);
  }, []);

  const handleGoogleLogin = useCallback(async () => {
    if (!firebaseConfig) return;
    setAuthLoading(true);
    setAuthError(null);
    try {
      const { auth } = getFirebaseAuthInstance(firebaseConfig);
      await signInWithGoogle(auth);
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  }, [firebaseConfig]);

  const handleEmailLogin = useCallback(
    async (email: string, password: string, isRegister: boolean) => {
      if (!firebaseConfig) return;
      setAuthLoading(true);
      setAuthError(null);
      try {
        const { auth } = getFirebaseAuthInstance(firebaseConfig);
        if (isRegister) {
          await registerWithEmail(auth, email, password);
        } else {
          await signInWithEmail(auth, email, password);
        }
      } catch (err) {
        setAuthError(formatFirebaseAuthError(err));
      } finally {
        setAuthLoading(false);
      }
    },
    [firebaseConfig],
  );

  const handleDemoLogin = useCallback(() => {
    setAuthError(null);
    setDemoOperator({
      mode: 'demo',
      name: 'Local Commander',
      email: null,
      photoUrl: null,
    });
  }, []);

  const handleSignOut = useCallback(async (reason?: string) => {
    if (firebaseUser && firebaseConfig) {
      const { auth } = getFirebaseAuthInstance(firebaseConfig);
      await logoutFirebase(auth);
    }
    if (googleOAuth) {
      clearGoogleOAuthSession();
      setGoogleOAuth(null);
    }
    setDemoOperator(null);
    if (reason) setAuthError(reason);
  }, [firebaseUser, firebaseConfig, googleOAuth]);

  return {
    firebaseReady: Boolean(firebaseConfig),
    googleClientId,
    authReady,
    operator,
    authLoading,
    authError,
    authedFetch,
    handleGoogleCredential,
    handleGoogleLogin,
    handleEmailLogin,
    handleDemoLogin,
    handleSignOut,
  };
}
