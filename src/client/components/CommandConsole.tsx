import { AlertCircle, X } from 'lucide-react';
import { AuthGate } from './AuthGate.js';
import { TopBar, type OperatorSession } from './TopBar.js';
import { TacticalMap } from './TacticalMap.js';
import { SwarmPanel } from './SwarmPanel.js';
import { useSwarmSimulation } from '../hooks/useSwarmSimulation.js';

interface CommandConsoleProps {
  firebaseReady: boolean;
  googleClientId: string | null;
  authReady: boolean;
  operator: OperatorSession | null;
  authLoading: boolean;
  authError: string | null;
  authedFetch: (input: string, init?: RequestInit) => Promise<Response>;
  onGoogleCredential: (idToken: string) => Promise<void>;
  onGoogleLogin: () => Promise<void>;
  onEmailLogin: (email: string, password: string, isRegister: boolean) => Promise<void>;
  onDemoLogin: () => void;
  onSignOut: (reason?: string) => Promise<void>;
  onBackToLanding: () => void;
}

function LoadingScreen({ message }: { message: string }) {
  return (
    <main className="flex min-h-screen w-screen items-center justify-center bg-[#070b12] text-slate-300">
      <div role="status" aria-live="polite" className="flex flex-col items-center gap-3">
        <div
          aria-hidden="true"
          className="h-8 w-8 animate-spin rounded-full border-2 border-cyan-400 border-t-transparent"
        />
        <p className="font-mono text-xs tracking-wider text-cyan-200">{message}</p>
      </div>
    </main>
  );
}

export default function CommandConsole({
  firebaseReady,
  googleClientId,
  authReady,
  operator,
  authLoading,
  authError,
  authedFetch,
  onGoogleCredential,
  onGoogleLogin,
  onEmailLogin,
  onDemoLogin,
  onSignOut,
  onBackToLanding,
}: CommandConsoleProps) {
  const {
    state,
    connected,
    selected,
    setSelected,
    actionError,
    srAnnouncement,
    dismissActionError,
    handleControl,
    handleScenarioChange,
    handleSpawnHazard,
    handleRemoveHazard,
    handleToggleEdge,
    handleCreateOrder,
    handleQuickOrder,
    handleSendCommand,
  } = useSwarmSimulation({
    operator,
    authedFetch,
    onAuthRejected: onSignOut,
  });

  if (!authReady) {
    return <LoadingScreen message="VERIFYING OPERATOR SESSION..." />;
  }

  if (!operator) {
    return (
      <AuthGate
        firebaseReady={firebaseReady}
        googleClientId={googleClientId}
        authLoading={authLoading}
        authError={authError}
        onGoogleCredential={onGoogleCredential}
        onGoogleLogin={onGoogleLogin}
        onEmailLogin={onEmailLogin}
        onDemoLogin={onDemoLogin}
        onBackToLanding={onBackToLanding}
      />
    );
  }

  if (!state) {
    return <LoadingScreen message="INITIALIZING AEGIS-SWARM TELEMETRY..." />;
  }

  return (
    <div className="flex min-h-screen w-full flex-col bg-[#070b12] text-slate-100 lg:h-screen lg:overflow-hidden">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-cyan-500 focus:px-3 focus:py-1.5 focus:text-xs focus:font-bold focus:text-slate-950"
      >
        Skip to tactical command center
      </a>

      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {srAnnouncement}
      </div>

      <TopBar
        state={state}
        connected={connected}
        operator={operator}
        onControl={handleControl}
        onScenarioChange={handleScenarioChange}
        onSignOut={() => void onSignOut()}
        onBackToLanding={onBackToLanding}
      />

      {actionError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 border-b border-rose-500/40 bg-rose-950/60 px-4 py-1.5 text-xs text-rose-200"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
            {actionError}
          </span>
          <button
            type="button"
            onClick={dismissActionError}
            aria-label="Dismiss error alert"
            className="rounded p-0.5 text-rose-300 hover:bg-rose-900/60 hover:text-white"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      <main
        id="main-content"
        className="grid flex-1 grid-cols-1 lg:min-h-0 lg:grid-cols-[1fr_410px] lg:overflow-hidden xl:grid-cols-[1fr_450px]"
      >
        <section
          aria-label="Tactical Disaster Theater Map"
          className="min-h-[380px] lg:min-h-0 lg:overflow-hidden"
        >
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

        <section
          aria-label="Swarm Telemetry and Operations"
          className="min-h-[360px] lg:min-h-0 lg:overflow-hidden"
        >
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
