import {
  Activity,
  AlertTriangle,
  LogOut,
  Pause,
  Play,
  RotateCcw,
  Route,
  ShieldAlert,
  StepForward,
  Truck,
  UserCheck,
} from 'lucide-react';
import { SCENARIOS } from '@shared/mapData.js';
import type { ScenarioPresetId, SimulationState } from '@shared/types.js';

export interface OperatorSession {
  mode: 'firebase' | 'demo';
  name: string;
  email: string | null;
  photoUrl: string | null;
}

interface TopBarProps {
  state: SimulationState;
  connected: boolean;
  operator: OperatorSession;
  onControl: (action: 'play' | 'pause' | 'step' | 'speed' | 'reset', speed?: 1 | 2 | 4) => void;
  onScenarioChange: (scenarioId: ScenarioPresetId) => void;
  onSignOut: () => void;
  onBackToLanding?: () => void;
}

export function TopBar({
  state,
  connected,
  operator,
  onControl,
  onScenarioChange,
  onSignOut,
  onBackToLanding,
}: TopBarProps) {
  const threatStyles: Record<SimulationState['threatLevel'], string> = {
    LOW: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    ELEVATED: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    SEVERE: 'bg-orange-500/15 text-orange-300 border-orange-500/40',
    CRITICAL: 'bg-rose-500/20 text-rose-300 border-rose-500/50 animate-pulse',
  };

  const simTimeDisplay = new Date(state.simTimeIso).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const connectionLabel = connected
    ? state.running
      ? 'Live telemetry connected, simulation running'
      : 'Telemetry connected, simulation paused'
    : 'Telemetry disconnected';

  return (
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 bg-[#0b101b]/95 px-3 py-2 backdrop-blur-md xl:flex-nowrap">
      {/* Left: Brand & Threat Status */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2.5">
          <div
            aria-hidden="true"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-400/40 bg-cyan-500/15 text-cyan-300 shadow-[0_0_16px_rgba(34,211,238,0.2)]"
          >
            <ShieldAlert className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-bold tracking-wider text-slate-100">AEGIS-SWARM</h1>
              <span
                role="status"
                aria-live="polite"
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wider ${threatStyles[state.threatLevel]}`}
              >
                {state.threatLevel} THREAT
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Autonomous Emergency Supply &amp; Logistics Swarm
            </p>
          </div>
        </div>

        <div aria-hidden="true" className="hidden h-7 w-px bg-slate-800 xl:block" />

        {/* Live KPI Strip */}
        <div role="region" aria-label="Key Performance Metrics" className="hidden items-center gap-2 xl:flex">
          <KpiPill
            icon={<Activity className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />}
            label="Delivered"
            value={`${state.metrics.ordersDelivered}/${state.metrics.ordersTotal}`}
            sub={`${state.metrics.totalUnitsDelivered} units`}
          />
          <KpiPill
            icon={<Truck className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />}
            label="Active Convoys"
            value={`${state.metrics.ordersActive}`}
            sub={`${state.metrics.fleetUtilizationPct}% fleet`}
          />
          <KpiPill
            icon={<Route className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />}
            label="Auto Reroutes"
            value={`${state.metrics.autonomousReroutes}`}
            sub={`${state.metrics.networkHealthPct}% net health`}
          />
          <KpiPill
            icon={<AlertTriangle className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />}
            label="Critical Zones"
            value={`${state.metrics.criticalZonesCount}`}
            sub={`${state.metrics.blockedCorridors} closed roads`}
          />
        </div>
      </div>

      {/* Right: Scenario Selector + Simulation Controls */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1">
          <label
            htmlFor="scenario-select"
            className="text-[10px] font-semibold uppercase tracking-wider text-slate-400"
          >
            Scenario
          </label>
          <select
            id="scenario-select"
            value={state.scenarioId}
            onChange={(e) => onScenarioChange(e.target.value as ScenarioPresetId)}
            className="cursor-pointer bg-transparent text-xs font-medium text-cyan-200"
          >
            {Object.values(SCENARIOS).map((sc) => (
              <option key={sc.id} value={sc.id} className="bg-slate-900 text-slate-100">
                {sc.name}
              </option>
            ))}
          </select>
        </div>

        <div
          aria-label={connectionLabel}
          className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 px-2 py-1 font-mono text-xs"
        >
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full ${
              connected ? (state.running ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400') : 'bg-rose-500'
            }`}
          />
          <span className="sr-only">{connectionLabel}</span>
          <span className="ml-1 text-slate-300">T+{state.tick}</span>
          <span aria-hidden="true" className="text-slate-400">
            |
          </span>
          <span className="text-cyan-300">{simTimeDisplay}Z</span>
        </div>

        <div
          role="group"
          aria-label="Simulation playback controls"
          className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 p-0.5"
        >
          <button
            type="button"
            aria-pressed={state.running}
            aria-label={state.running ? 'Pause simulation' : 'Resume simulation'}
            onClick={() => onControl(state.running ? 'pause' : 'play')}
            className={`inline-flex min-h-7 items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition ${
              state.running
                ? 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'
                : 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
            }`}
          >
            {state.running ? (
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {state.running ? 'Pause' : 'Resume'}
          </button>

          <button
            type="button"
            title="Advance 1 tick"
            aria-label="Advance simulation by 1 tick"
            onClick={() => onControl('step')}
            className="inline-flex min-h-7 min-w-7 items-center justify-center rounded-md p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-cyan-300"
          >
            <StepForward className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            title="Reset Scenario"
            aria-label="Reset current disaster scenario"
            onClick={() => onControl('reset')}
            className="inline-flex min-h-7 min-w-7 items-center justify-center rounded-md p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-rose-300"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div
          role="group"
          aria-label="Simulation speed multiplier"
          className="flex items-center rounded-lg border border-slate-800 bg-slate-900/90 p-0.5 font-mono text-[11px]"
        >
          {([1, 2, 4] as const).map((spd) => (
            <button
              key={spd}
              type="button"
              aria-pressed={state.speedMultiplier === spd}
              aria-label={`${spd}x simulation speed`}
              onClick={() => onControl('speed', spd)}
              className={`rounded-md px-2 py-1 transition ${
                state.speedMultiplier === spd
                  ? 'bg-cyan-500/25 font-semibold text-cyan-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {spd}x
            </button>
          ))}
        </div>

        {/* Authenticated Operator Pill */}
        <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/90 px-2 py-1">
          {operator.photoUrl ? (
            <img
              src={operator.photoUrl}
              alt={operator.name}
              className="h-5 w-5 rounded-full border border-cyan-400/50 object-cover"
              referrerPolicy="no-referrer"
            />
          ) : (
            <UserCheck className="h-4 w-4 text-cyan-300" aria-hidden="true" />
          )}
          <div className="hidden leading-tight sm:block">
            <div className="max-w-[110px] truncate text-[11px] font-semibold text-slate-100">
              {operator.name}
            </div>
            <div className="font-mono text-[9px] text-cyan-300">
              {operator.mode === 'firebase' ? 'GOOGLE AUTH' : 'DEMO MODE'}
            </div>
          </div>
          <button
            type="button"
            title="Sign Out"
            aria-label="Sign out of operator session"
            onClick={onSignOut}
            className="inline-flex min-h-7 min-w-7 items-center justify-center rounded p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-rose-300"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {onBackToLanding && (
          <button
            type="button"
            onClick={onBackToLanding}
            className="rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-cyan-500/50 hover:text-cyan-200"
          >
            Overview
          </button>
        )}
      </div>
    </header>
  );
}

function KpiPill({
  icon,
  label,
  value,
  sub,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-slate-800/90 bg-slate-900/75 px-2.5 py-1">
      {icon}
      <div className="leading-tight">
        <div className="flex items-baseline gap-1.5">
          <span className="text-[10px] uppercase tracking-wider text-slate-400">{label}</span>
          <span className="font-mono text-xs font-bold text-slate-100">{value}</span>
        </div>
        <div className="text-[10px] text-slate-400">{sub}</div>
      </div>
    </div>
  );
}
