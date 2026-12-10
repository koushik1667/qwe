import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Lock, Mail, ShieldAlert } from 'lucide-react';
import { loadGoogleGsiScript } from '../lib/googleAuth.js';

interface AuthGateProps {
  firebaseReady: boolean;
  googleClientId: string | null;
  authLoading: boolean;
  authError: string | null;
  onGoogleCredential: (idToken: string) => Promise<void>;
  onGoogleLogin: () => Promise<void>;
  onEmailLogin: (email: string, password: string, isRegister: boolean) => Promise<void>;
  onDemoLogin: () => void;
  onBackToLanding?: () => void;
}

export function AuthGate({
  firebaseReady,
  googleClientId,
  authLoading,
  authError,
  onGoogleCredential,
  onGoogleLogin,
  onEmailLogin,
  onDemoLogin,
  onBackToLanding,
}: AuthGateProps) {
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [gsiReady, setGsiReady] = useState(false);
  const gsiBtnRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!googleClientId) return;
    let mounted = true;

    loadGoogleGsiScript()
      .then(() => {
        if (!mounted || !gsiBtnRef.current || !window.google?.accounts?.id) return;
        window.google.accounts.id.initialize({
          client_id: googleClientId,
          callback: (resp) => {
            if (resp.credential) {
              void onGoogleCredential(resp.credential);
            }
          },
        });
        gsiBtnRef.current.innerHTML = '';
        window.google.accounts.id.renderButton(gsiBtnRef.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'rectangular',
          width: 398,
        });
        setGsiReady(true);
      })
      .catch(() => {
        if (mounted) setGsiReady(false);
      });

    return () => {
      mounted = false;
    };
  }, [googleClientId, onGoogleCredential]);

  return (
    <main className="relative flex min-h-screen w-screen items-center justify-center overflow-y-auto bg-[#060a12] p-4 text-slate-100">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'radial-gradient(circle at 20% 20%, rgba(34,211,238,0.22), transparent 45%), radial-gradient(circle at 80% 80%, rgba(168,85,247,0.18), transparent 45%)',
        }}
      />

      <section
        aria-labelledby="auth-heading"
        className="relative z-10 w-full max-w-md rounded-2xl border border-slate-800/90 bg-[#0b111e]/95 p-6 shadow-2xl backdrop-blur-xl"
      >
        <div className="mb-6 flex items-center gap-3">
          <div
            aria-hidden="true"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-cyan-400/40 bg-cyan-500/15 text-cyan-300 shadow-[0_0_24px_rgba(34,211,238,0.25)]"
          >
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div>
            <h1 id="auth-heading" className="text-lg font-bold tracking-wider text-slate-100">
              AEGIS-SWARM
            </h1>
            <p className="text-xs text-slate-400">
              Emergency Logistics Command · Operator Sign-In
            </p>
          </div>
        </div>

        {authError && (
          <div
            id="auth-error-banner"
            role="alert"
            aria-live="assertive"
            className="mb-4 flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/35 px-3 py-2.5 text-xs text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
            <span>{authError}</span>
          </div>
        )}

        {googleClientId && (
          <div role="region" aria-label="Google Identity Services Sign-In" className="mb-3 flex flex-col items-center">
            <div
              ref={gsiBtnRef}
              className="flex min-h-[42px] w-full justify-center overflow-hidden rounded-lg"
            />
          </div>
        )}

        {(!googleClientId || !gsiReady || firebaseReady) && (
          <button
            type="button"
            disabled={!firebaseReady || authLoading}
            aria-busy={authLoading}
            onClick={() => void onGoogleLogin()}
            className={`flex w-full items-center justify-center gap-2.5 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-lg transition disabled:cursor-not-allowed disabled:opacity-45 ${
              googleClientId && gsiReady
                ? 'border border-slate-700 bg-slate-900 text-slate-100 hover:border-cyan-500/50 hover:bg-slate-800'
                : 'bg-white text-slate-900 hover:bg-slate-100'
            }`}
          >
            <GoogleMark />
            {authLoading
              ? 'Authenticating...'
              : googleClientId && gsiReady
                ? 'Sign in with Google (Firebase)'
                : 'Sign in with Google'}
          </button>
        )}

        {firebaseReady && (
          <div className="mt-3">
            <button
              type="button"
              aria-expanded={showEmailForm}
              aria-controls="email-auth-form"
              onClick={() => setShowEmailForm((v) => !v)}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/70 py-2 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white"
            >
              <Mail className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
              {showEmailForm ? 'Hide Email Sign-In' : 'Sign in with Email & Password'}
            </button>

            {showEmailForm && (
              <form
                id="email-auth-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void onEmailLogin(email, password, isRegister);
                }}
                className="mt-3 space-y-2.5 rounded-xl border border-slate-800 bg-slate-900/60 p-3"
              >
                <div>
                  <label htmlFor="auth-email" className="mb-1 block text-[11px] font-medium text-slate-300">
                    Operator Email
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    aria-invalid={Boolean(authError)}
                    aria-describedby={authError ? 'auth-error-banner' : undefined}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="operator@agency.gov"
                    className="w-full rounded-lg border border-slate-700 bg-[#070b14] px-3 py-1.5 text-xs text-slate-100 placeholder-slate-400 focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label htmlFor="auth-password" className="mb-1 block text-[11px] font-medium text-slate-300">
                    Password
                  </label>
                  <input
                    id="auth-password"
                    type="password"
                    required
                    minLength={6}
                    autoComplete={isRegister ? 'new-password' : 'current-password'}
                    aria-invalid={Boolean(authError)}
                    aria-describedby={authError ? 'auth-error-banner' : undefined}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password (min 6 chars)"
                    className="w-full rounded-lg border border-slate-700 bg-[#070b14] px-3 py-1.5 text-xs text-slate-100 placeholder-slate-400 focus:border-cyan-500"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setIsRegister((v) => !v)}
                    className="text-[11px] text-cyan-300 hover:underline"
                  >
                    {isRegister ? 'Have an account? Sign In' : 'New operator? Create account'}
                  </button>
                  <button
                    type="submit"
                    disabled={authLoading}
                    aria-busy={authLoading}
                    className="flex items-center gap-1 rounded-lg bg-cyan-500/25 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/40 disabled:opacity-50"
                  >
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    {isRegister ? 'Register' : 'Sign In'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        <div className="mt-4 space-y-2 border-t border-slate-800/80 pt-3">
          <button
            type="button"
            onClick={onDemoLogin}
            className="w-full rounded-xl border border-slate-700/70 bg-slate-900/50 py-2 text-xs font-medium text-slate-300 transition hover:border-cyan-500/40 hover:text-cyan-200"
          >
            Continue in Local Operator Demo Mode
          </button>
          {onBackToLanding && (
            <button
              type="button"
              onClick={onBackToLanding}
              className="w-full rounded-xl py-1.5 text-xs font-medium text-slate-400 transition hover:text-slate-200"
            >
              ← Back to AEGIS-SWARM Overview
            </button>
          )}
        </div>
      </section>
    </main>
  );
}

function GoogleMark() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}
