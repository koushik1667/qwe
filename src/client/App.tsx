import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import type {
  HazardType,
  PriorityLevel,
  ScenarioPresetId,
  SimulationState,
  SupplyCategory,
} from '@shared/types.js';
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
} from './lib/firebase.js';
import {
  type GoogleOAuthSession,
  clearGoogleOAuthSession,
  decodeGoogleCredential,
  getEnvGoogleClientId,
  getSavedGoogleOAuthSession,
  saveGoogleOAuthSession,
} from './lib/googleAuth.js';
import { AuthGate } from './components/AuthGate.js';
import { TopBar, type OperatorSession } from './components/TopBar.js';
import { TacticalMap, type SelectedEntity } from './components/TacticalMap.js';
import { SwarmPanel } from './components/SwarmPanel.js';

interface AuthServerConfigResponse {
  configured: boolean;
  googleClientId: string | null;
  requireAuth: boolean;
  clientConfig: FirebaseClientConfig | null;
}

export default function App() {
  const [firebaseConfig, setFirebaseConfig] = useState<FirebaseClientConfig | null>(() => {
    return getEnvFirebaseConfig() ?? getStoredFirebaseConfig();
  });
  const [googleClientId, setGoogleClientId] = useState<string | null>(() => getEnvGoogleClientId());
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [googleOAuth, setGoogleOAuth] = useState<GoogleOAuthSession | null>(() =>
    getSavedGoogleOAuthSession(),
  );
  const [demoOperator, setDemoOperator] = useState<OperatorSession | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [state, setState] = useState<SimulationState | null>(null);
  const [connected, setConnected] = useState(false);
  const [selected, setSelected] = useState<SelectedEntity>(null);

  // Fetch server-side auth config if client .env wasn't set
  useEffect(() => {
    fetch('/api/auth/config')
      .then((r) => r.json())
      .then((data: AuthServerConfigResponse) => {
        if (!firebaseConfig && data.clientConfig) {
          setFirebaseConfig(data.clientConfig);
        }
        if (!googleClientId && data.googleClientId) {
          setGoogleClientId(data.googleClientId);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!firebaseConfig) setAuthReady(true);
      });
  }, []);

  // Subscribe to Firebase Auth state whenever Firebase config is present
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
        photoUrl: firebaseUser.photoURL,
      };
    }
    if (googleOAuth) {
      return {
        mode: 'firebase',
        name: googleOAuth.name,
        email: googleOAuth.email,
        photoUrl: googleOAuth.picture,
      };
    }
    return demoOperator;
  }, [firebaseUser, googleOAuth, demoOperator]);

  // Helper to attach Firebase/Google ID token or Demo Operator headers to API requests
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

  // Connect live simulation state & SSE stream once operator is authenticated
  useEffect(() => {
    if (!operator) return;
    let active = true;

    authedFetch('/api/state')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: SimulationState | null) => {
        if (active && data) setState(data);
      })
      .catch(() => {});

    const es = new EventSource('/api/stream');
    es.onopen = () => {
      if (active) setConnected(true);
    };
    es.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(evt.data) as SimulationState;
        if (active) {
          setState(parsed);
          setConnected(true);
        }
      } catch {
        // ignore keepalive parse errors
      }
    };
    es.onerror = () => {
      if (active) setConnected(false);
    };

    return () => {
      active = false;
      es.close();
    };
  }, [operator, authedFetch]);

  const handleGoogleCredential = useCallback(async (idToken: string) => {
    const decoded = decodeGoogleCredential(idToken);
    if (!decoded) {
      setAuthError('Received an invalid Google ID token.');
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

  const handleSignOut = useCallback(async () => {
    if (firebaseUser && firebaseConfig) {
      const { auth } = getFirebaseAuthInstance(firebaseConfig);
      await logoutFirebase(auth);
    }
    if (googleOAuth) {
      clearGoogleOAuthSession();
      setGoogleOAuth(null);
    }
    setDemoOperator(null);
    setState(null);
  }, [firebaseUser, firebaseConfig, googleOAuth]);

  const handleControl = useCallback(
    async (action: 'play' | 'pause' | 'step' | 'speed' | 'reset', speed?: 1 | 2 | 4) => {
      const res = await authedFetch('/api/control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, speed }),
      });
      if (res.ok) setState(await res.json());
    },
    [authedFetch],
  );

  const handleScenarioChange = useCallback(
    async (scenarioId: ScenarioPresetId) => {
      const res = await authedFetch(`/api/scenarios/${scenarioId}`, { method: 'POST' });
      if (res.ok) {
        setState(await res.json());
        setSelected(null);
      }
    },
    [authedFetch],
  );

  const handleSpawnHazard = useCallback(
    async (type: HazardType, x: number, y: number) => {
      const res = await authedFetch('/api/hazards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, x, y }),
      });
      if (res.ok) {
        const data = await res.json();
        setState(data.state);
      }
    },
    [authedFetch],
  );

  const handleRemoveHazard = useCallback(
    async (id: string) => {
      const res = await authedFetch(`/api/hazards/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setState(await res.json());
        setSelected((prev) => (prev?.kind === 'hazard' && prev.id === id ? null : prev));
      }
    },
    [authedFetch],
  );

  const handleToggleEdge = useCallback(
    async (id: string) => {
      const res = await authedFetch(`/api/edges/${id}/toggle`, { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setState(data.state);
      }
    },
    [authedFetch],
  );

  const handleCreateOrder = useCallback(
    async (payload: {
      demandZoneId: string;
      category: SupplyCategory;
      quantity: number;
      priority: PriorityLevel;
    }) => {
      const res = await authedFetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await res.json();
        setState(data.state);
      }
    },
    [authedFetch],
  );

  const handleQuickOrder = useCallback(
    (demandZoneId: string, category: SupplyCategory) => {
      void handleCreateOrder({
        demandZoneId,
        category,
        quantity: 55,
        priority: 'CRITICAL',
      });
    },
    [handleCreateOrder],
  );

  const handleSendCommand = useCallback(
    async (command: string): Promise<string | undefined> => {
      const res = await authedFetch('/api/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command }),
      });
      if (!res.ok) return undefined;
      const data = (await res.json()) as { reply: string; state: SimulationState };
      setState(data.state);
      return data.reply;
    },
    [authedFetch],
  );

  if (!authReady) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#070b12] text-slate-300">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-cyan-400 border-t-transparent" />
          <p className="font-mono text-xs tracking-wider text-cyan-200">
            VERIFYING OPERATOR SESSION...
          </p>
        </div>
      </div>
    );
  }

  if (!operator) {
    return (
      <AuthGate
        firebaseReady={Boolean(firebaseConfig)}
        googleClientId={googleClientId}
        authLoading={authLoading}
        authError={authError}
        onGoogleCredential={handleGoogleCredential}
        onGoogleLogin={handleGoogleLogin}
        onEmailLogin={handleEmailLogin}
        onDemoLogin={handleDemoLogin}
      />
    );
  }

  if (!state) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#070b12] text-slate-300">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-cyan-400 border-t-transparent" />
          <p className="font-mono text-xs tracking-wider text-cyan-200">
            INITIALIZING AEGIS-SWARM TELEMETRY...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#070b12] text-slate-100">
      <TopBar
        state={state}
        connected={connected}
        operator={operator}
        onControl={handleControl}
        onScenarioChange={handleScenarioChange}
        onSignOut={handleSignOut}
      />

      <main className="grid flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[1fr_410px] xl:grid-cols-[1fr_450px]">
        <section className="min-h-[340px] overflow-hidden">
          <TacticalMap
            state={state}
            selected={selected}
            onSelect={setSelected}
            onSpawnHazard={handleSpawnHazard}
            onRemoveHazard={handleRemoveHazard}
            onToggleEdge={handleToggleEdge}
            onQuickOrder={handleQuickOrder}
          />
        </section>

        <section className="min-h-[300px] overflow-hidden">
          <SwarmPanel
            state={state}
            selected={selected}
            onSelect={setSelected}
            onCreateOrder={handleCreateOrder}
            onSendCommand={handleSendCommand}
            onRemoveHazard={handleRemoveHazard}
            onSpawnHazard={handleSpawnHazard}
          />
        </section>
      </main>
    </div>
  );
}
