import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  Settings2,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import {
  type FirebaseClientConfig,
  clearStoredFirebaseConfig,
  parseFirebaseConfigSnippet,
  saveStoredFirebaseConfig,
} from '../lib/firebase.js';

interface AuthGateProps {
  firebaseConfig: FirebaseClientConfig | null;
  configSource: 'env' | 'server' | 'localStorage' | null;
  requireAuth: boolean;
  authLoading: boolean;
  authError: string | null;
  onGoogleLogin: () => Promise<void>;
  onEmailLogin: (email: string, password: string, isRegister: boolean) => Promise<void>;
  onDemoLogin: () => void;
  onConfigUpdated: (config: FirebaseClientConfig | null) => void;
}

export function AuthGate({
  firebaseConfig,
  configSource,
  requireAuth,
  authLoading,
  authError,
  onGoogleLogin,
  onEmailLogin,
  onDemoLogin,
  onConfigUpdated,
}: AuthGateProps) {
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [showConfigEditor, setShowConfigEditor] = useState(!firebaseConfig);
  const [snippetInput, setSnippetInput] = useState('');
  const [configErr, setConfigErr] = useState<string | null>(null);
  const [formCfg, setFormCfg] = useState<FirebaseClientConfig>({
    apiKey: firebaseConfig?.apiKey ?? '',
    authDomain: firebaseConfig?.authDomain ?? '',
    projectId: firebaseConfig?.projectId ?? '',
    storageBucket: firebaseConfig?.storageBucket ?? '',
    messagingSenderId: firebaseConfig?.messagingSenderId ?? '',
    appId: firebaseConfig?.appId ?? '',
  });

  const handleSnippetPaste = (raw: string) => {
    setSnippetInput(raw);
    const parsed = parseFirebaseConfigSnippet(raw);
    if (parsed) {
      setFormCfg(parsed);
      setConfigErr(null);
    }
  };

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formCfg.apiKey.trim() || !formCfg.authDomain.trim() || !formCfg.projectId.trim() || !formCfg.appId.trim()) {
      setConfigErr('apiKey, authDomain, projectId, and appId are required.');
      return;
    }
    const clean: FirebaseClientConfig = {
      apiKey: formCfg.apiKey.trim(),
      authDomain: formCfg.authDomain.trim(),
      projectId: formCfg.projectId.trim(),
      storageBucket: formCfg.storageBucket?.trim() ?? '',
      messagingSenderId: formCfg.messagingSenderId?.trim() ?? '',
      appId: formCfg.appId.trim(),
    };
    saveStoredFirebaseConfig(clean);
    setConfigErr(null);
    setShowConfigEditor(false);
    onConfigUpdated(clean);
  };

  const handleClearConfig = () => {
    clearStoredFirebaseConfig();
    setFormCfg({ apiKey: '', authDomain: '', projectId: '', storageBucket: '', messagingSenderId: '', appId: '' });
    setSnippetInput('');
    onConfigUpdated(null);
  };

  return (
    <div className="relative flex min-h-screen w-screen items-center justify-center overflow-y-auto bg-[#060a12] p-4 text-slate-100">
      {/* Subtle tactical backdrop */}
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'radial-gradient(circle at 20% 20%, rgba(34,211,238,0.22), transparent 45%), radial-gradient(circle at 80% 80%, rgba(168,85,247,0.18), transparent 45%)',
        }}
      />

      <div className="relative z-10 w-full max-w-md rounded-2xl border border-slate-800/90 bg-[#0b111e]/95 p-6 shadow-2xl backdrop-blur-xl">
        {/* Brand Header */}
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-cyan-400/40 bg-cyan-500/15 text-cyan-300 shadow-[0_0_24px_rgba(34,211,238,0.25)]">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-wider text-slate-100">AEGIS-SWARM</h1>
            <p className="text-xs text-slate-400">
              Emergency Logistics Command · Operator Sign-In
            </p>
          </div>
        </div>

        {/* Firebase Status Pill */}
        <div className="mb-4 flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/75 px-3 py-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            {firebaseConfig ? (
              <>
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <div className="truncate">
                  <span className="font-medium text-emerald-300">Firebase Connected</span>
                  <span className="ml-1.5 font-mono text-[11px] text-slate-400">
                    ({firebaseConfig.projectId})
                  </span>
                </div>
              </>
            ) : (
              <>
                <KeyRound className="h-4 w-4 shrink-0 text-amber-400" />
                <span className="font-medium text-amber-200">Firebase Config Required</span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowConfigEditor((v) => !v)}
            className="flex shrink-0 items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-200 transition hover:border-cyan-500/50 hover:text-cyan-200"
          >
            <Settings2 className="h-3 w-3" />
            {showConfigEditor ? 'Hide' : 'Setup'}
          </button>
        </div>

        {authError && (
          <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/35 px-3 py-2.5 text-xs text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{authError}</span>
          </div>
        )}

        {/* Primary Google Sign-In Button */}
        <button
          type="button"
          disabled={!firebaseConfig || authLoading}
          onClick={() => void onGoogleLogin()}
          className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 shadow-lg transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <GoogleMark />
          {authLoading ? 'Authenticating...' : 'Sign in with Google'}
        </button>

        {/* Secondary Email/Password Firebase Login */}
        {firebaseConfig && (
          <div className="mt-3">
            <button
              type="button"
              onClick={() => setShowEmailForm((v) => !v)}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/70 py-2 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white"
            >
              <Mail className="h-3.5 w-3.5 text-cyan-400" />
              {showEmailForm ? 'Hide Email Sign-In' : 'Sign in with Email & Password'}
            </button>

            {showEmailForm && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void onEmailLogin(email, password, isRegister);
                }}
                className="mt-3 space-y-2.5 rounded-xl border border-slate-800 bg-slate-900/60 p-3"
              >
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="operator@agency.gov"
                  className="w-full rounded-lg border border-slate-700 bg-[#070b14] px-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password (min 6 chars)"
                  className="w-full rounded-lg border border-slate-700 bg-[#070b14] px-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
                />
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
                    className="flex items-center gap-1 rounded-lg bg-cyan-500/25 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/40 disabled:opacity-50"
                  >
                    <Lock className="h-3 w-3" />
                    {isRegister ? 'Register' : 'Sign In'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Firebase Configuration Panel */}
        {showConfigEditor && (
          <form
            onSubmit={handleSaveConfig}
            className="mt-4 space-y-2.5 rounded-xl border border-cyan-500/30 bg-[#070b14]/90 p-3.5 text-xs"
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-cyan-200">Firebase Web App Config</span>
              {configSource === 'localStorage' && (
                <button
                  type="button"
                  onClick={handleClearConfig}
                  className="flex items-center gap-1 text-[11px] text-rose-300 hover:text-rose-200"
                >
                  <Trash2 className="h-3 w-3" />
                  Clear Saved
                </button>
              )}
            </div>
            <p className="text-[11px] leading-relaxed text-slate-400">
              Paste your <code className="text-cyan-300">firebaseConfig</code> snippet from Firebase Console
              (Project Settings → Web App, with Google Sign-In enabled) or add keys to{' '}
              <code className="text-cyan-300">.env</code>.
            </p>
            <textarea
              rows={3}
              value={snippetInput}
              onChange={(e) => handleSnippetPaste(e.target.value)}
              placeholder={`const firebaseConfig = {\n  apiKey: "...",\n  authDomain: "...",\n  projectId: "...",\n  appId: "..."\n};`}
              className="w-full rounded-lg border border-slate-800 bg-slate-950 p-2 font-mono text-[11px] text-slate-200 placeholder-slate-600 outline-none focus:border-cyan-500"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={formCfg.apiKey}
                onChange={(e) => setFormCfg((c) => ({ ...c, apiKey: e.target.value }))}
                placeholder="apiKey *"
                className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 font-mono text-[11px] text-slate-100 outline-none focus:border-cyan-500"
              />
              <input
                type="text"
                value={formCfg.authDomain}
                onChange={(e) => setFormCfg((c) => ({ ...c, authDomain: e.target.value }))}
                placeholder="authDomain *"
                className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 font-mono text-[11px] text-slate-100 outline-none focus:border-cyan-500"
              />
              <input
                type="text"
                value={formCfg.projectId}
                onChange={(e) => setFormCfg((c) => ({ ...c, projectId: e.target.value }))}
                placeholder="projectId *"
                className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 font-mono text-[11px] text-slate-100 outline-none focus:border-cyan-500"
              />
              <input
                type="text"
                value={formCfg.appId}
                onChange={(e) => setFormCfg((c) => ({ ...c, appId: e.target.value }))}
                placeholder="appId *"
                className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 font-mono text-[11px] text-slate-100 outline-none focus:border-cyan-500"
              />
            </div>
            {configErr && <p className="text-[11px] text-rose-300">{configErr}</p>}
            <button
              type="submit"
              className="w-full rounded-lg bg-cyan-500/25 py-1.5 font-semibold text-cyan-200 transition hover:bg-cyan-500/40"
            >
              Save &amp; Connect Firebase
            </button>
          </form>
        )}

        {/* Local Demo Fallback when auth isn't strictly enforced */}
        {!requireAuth && (
          <div className="mt-4 border-t border-slate-800/80 pt-3">
            <button
              type="button"
              onClick={onDemoLogin}
              className="w-full rounded-xl border border-slate-700/70 bg-slate-900/50 py-2 text-xs font-medium text-slate-300 transition hover:border-cyan-500/40 hover:text-cyan-200"
            >
              Continue in Local Operator Demo Mode
            </button>
          </div>
        )}
      </div>
    </div>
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
