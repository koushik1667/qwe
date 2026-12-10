import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { LandingPage } from './components/LandingPage.js';
import { useOperatorAuth } from './hooks/useOperatorAuth.js';

const CommandConsole = lazy(() => import('./components/CommandConsole.js'));

type AppView = 'landing' | 'console';

function getInitialView(): AppView {
  if (typeof window === 'undefined') return 'landing';
  const p = window.location.pathname.toLowerCase();
  if (p === '/console' || p === '/app' || p === '/login') {
    return 'console';
  }
  return 'landing';
}

export default function App() {
  const [view, setView] = useState<AppView>(getInitialView);

  const navigateView = useCallback((next: AppView) => {
    setView(next);
    if (typeof window !== 'undefined') {
      const targetPath = next === 'console' ? '/console' : '/';
      if (window.location.pathname !== targetPath) {
        window.history.pushState({ view: next }, '', targetPath);
      }
      window.scrollTo({ top: 0 });
    }
  }, []);

  useEffect(() => {
    const onPopState = () => setView(getInitialView());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const auth = useOperatorAuth();

  // Keep page overscroll ground matched to active surface (white on landing, slate-black in console)
  useEffect(() => {
    const bg = view === 'landing' ? '#ffffff' : '#070b12';
    document.documentElement.style.backgroundColor = bg;
    document.body.style.backgroundColor = bg;
  }, [view]);

  if (view === 'landing') {
    return (
      <LandingPage
        isAuthenticated={Boolean(auth.operator)}
        onLaunchAuth={() => navigateView('console')}
        onLaunchDemo={() => {
          if (!auth.operator) auth.handleDemoLogin();
          navigateView('console');
        }}
      />
    );
  }

  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen w-screen items-center justify-center bg-[#070b12] text-slate-300">
          <div role="status" aria-live="polite" className="flex flex-col items-center gap-3">
            <div
              aria-hidden="true"
              className="h-8 w-8 animate-spin rounded-full border-2 border-cyan-400 border-t-transparent"
            />
            <p className="font-mono text-xs tracking-wider text-cyan-200">
              LOADING COMMAND CONSOLE...
            </p>
          </div>
        </main>
      }
    >
      <CommandConsole
        firebaseReady={auth.firebaseReady}
        googleClientId={auth.googleClientId}
        authReady={auth.authReady}
        operator={auth.operator}
        authLoading={auth.authLoading}
        authError={auth.authError}
        authedFetch={auth.authedFetch}
        onGoogleCredential={auth.handleGoogleCredential}
        onGoogleLogin={auth.handleGoogleLogin}
        onEmailLogin={auth.handleEmailLogin}
        onDemoLogin={auth.handleDemoLogin}
        onSignOut={auth.handleSignOut}
        onBackToLanding={() => navigateView('landing')}
      />
    </Suspense>
  );
}
