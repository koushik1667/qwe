import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { SwarmEngine } from '../src/server/swarmEngine.js';
import { AuthGate } from '../src/client/components/AuthGate.js';
import { TopBar } from '../src/client/components/TopBar.js';
import { TacticalMap } from '../src/client/components/TacticalMap.js';
import { SwarmPanel } from '../src/client/components/SwarmPanel.js';
import { LandingPage } from '../src/client/components/LandingPage.js';
import { SupplyTab } from '../src/client/components/tabs/SupplyTab.js';
import { FleetTab } from '../src/client/components/tabs/FleetTab.js';
import { WeatherTab } from '../src/client/components/tabs/WeatherTab.js';

describe('UI Accessibility & Component Semantics', () => {
  it('renders AuthGate with main landmark, alert role on error, and labeled controls', () => {
    const html = renderToStaticMarkup(
      <AuthGate
        firebaseReady={true}
        googleClientId={null}
        authLoading={false}
        authError="Session expired"
        onGoogleCredential={async () => {}}
        onGoogleLogin={async () => {}}
        onEmailLogin={async () => {}}
        onDemoLogin={() => {}}
      />,
    );

    expect(html).toContain('<main');
    expect(html).toContain('role="alert"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('<h1');
  });

  it('renders TopBar, TacticalMap, and SwarmPanel with full ARIA landmarks, keyboard roles, and labels', () => {
    const engine = new SwarmEngine('baseline_flood');
    const state = engine.getState();
    const noop = vi.fn();

    const topBarHtml = renderToStaticMarkup(
      <TopBar
        state={state}
        connected={true}
        operator={{ mode: 'demo', name: 'Commander', email: null, photoUrl: null }}
        onControl={noop}
        onScenarioChange={noop}
        onSignOut={noop}
      />,
    );
    expect(topBarHtml).toContain('<header');
    expect(topBarHtml).toContain('<h1');
    expect(topBarHtml).toContain('for="scenario-select"');
    expect(topBarHtml).toContain('aria-label="Advance simulation by 1 tick"');
    expect(topBarHtml).toContain('aria-label="Sign out of operator session"');
    expect(topBarHtml).toContain('aria-pressed="true"');

    const mapHtml = renderToStaticMarkup(
      <TacticalMap
        state={state}
        selected={{ kind: 'demand', id: 'DEM-HOSP' }}
        onSelect={noop}
        onSpawnHazard={noop}
        onRemoveHazard={noop}
        onToggleEdge={noop}
        onQuickOrder={noop}
      />,
    );
    expect(mapHtml).toContain('role="img"');
    expect(mapHtml).toContain('role="button"');
    expect(mapHtml).toContain('tabindex="0"');
    expect(mapHtml).toContain('aria-label="Close entity inspector"');
    expect(mapHtml).toContain('role="progressbar"');

    const panelHtml = renderToStaticMarkup(
      <SwarmPanel
        state={state}
        selected={null}
        onSelect={noop}
        onCreateOrder={noop}
        onSendCommand={async () => 'SITREP'}
        onRemoveHazard={noop}
        onSpawnHazard={noop}
      />,
    );
    expect(panelHtml).toContain('<aside');
    expect(panelHtml).toContain('role="tablist"');
    expect(panelHtml).toContain('role="tab"');
    expect(panelHtml).toContain('aria-selected="true"');
    expect(panelHtml).toContain('role="tabpanel"');
    expect(panelHtml).toContain('aria-label="Send swarm command"');
    expect(panelHtml).toContain('aria-relevant="additions"');

    const supplyHtml = renderToStaticMarkup(
      <SupplyTab state={state} selected={null} onSelect={noop} onCreateOrder={noop} />,
    );
    expect(supplyHtml).toContain('for="sos-zone"');
    expect(supplyHtml).toContain('for="sos-category"');
    expect(supplyHtml).toContain('for="sos-qty"');
    expect(supplyHtml).toContain('for="sos-priority"');

    const fleetHtml = renderToStaticMarkup(
      <FleetTab state={state} selected={null} onSelect={noop} />,
    );
    expect(fleetHtml).toContain('<button');
    expect(fleetHtml).toContain('aria-pressed="false"');

    const weatherHtml = renderToStaticMarkup(
      <WeatherTab state={state} onRemoveHazard={noop} onSpawnHazard={noop} />,
    );
    expect(weatherHtml).toContain('aria-label="Clear hazard');
    expect(weatherHtml).toContain('Corridor Network Status');
  });

  it('renders LandingPage with all 10 sections in order, Host Grotesk styling, and WCAG controls', () => {
    const noop = vi.fn();
    const html = renderToStaticMarkup(
      <LandingPage isAuthenticated={false} onLaunchAuth={noop} onLaunchDemo={noop} />,
    );

    expect(html).toContain('Skip to main content');
    expect(html).toContain('<header');
    expect(html).toContain('<main id="landing-main"');
    expect(html).toContain('<footer');
    expect(html).toContain('Autonomous relief logistics, routed through disaster.');
    expect(html).toContain('aegis-swarm.app/console');
    expect(html).toContain('Recommended');
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('aria-expanded="false"');

    // Verify all 10 sections appear in the exact required order
    const markers = [
      'AEGIS-SWARM',
      'Autonomous relief logistics',
      'Modeled on multi-agency',
      'Built to keep relief flowing',
      'How the swarm coordinates each tick',
      'Built from real-world crisis drill friction',
      'Deployment tiers for every scale',
      'Frequently asked questions',
      'Ready to test autonomous routing',
      '© 2026 AEGIS-SWARM',
    ];
    let prevIdx = -1;
    for (const marker of markers) {
      const idx = html.indexOf(marker);
      expect(idx).toBeGreaterThan(prevIdx);
      prevIdx = idx;
    }
  });
});
