import { CloudRain, Trash2 } from 'lucide-react';
import type { HazardType, SimulationState } from '@shared/types.js';

interface WeatherTabProps {
  state: SimulationState;
  onRemoveHazard: (id: string) => void;
  onSpawnHazard: (type: HazardType, x: number, y: number) => void;
}

export function WeatherTab({ state, onRemoveHazard, onSpawnHazard }: WeatherTabProps) {
  const openCount = state.edges.filter((e) => e.status === 'OPEN').length;
  const congestedCount = state.edges.filter((e) => e.status === 'CONGESTED').length;
  const floodedCount = state.edges.filter((e) => e.status === 'FLOODED').length;
  const blockedCount = state.edges.filter((e) => e.status === 'BLOCKED').length;

  return (
    <div className="space-y-4">
      {/* Active Weather Hazards */}
      <section aria-labelledby="weather-radar-heading" className="space-y-2">
        <div className="flex items-center justify-between">
          <h2
            id="weather-radar-heading"
            className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-300"
          >
            <CloudRain className="h-3.5 w-3.5" aria-hidden="true" />
            Weather &amp; Hazard Radar ({state.hazards.length})
          </h2>
          <button
            type="button"
            onClick={() => onSpawnHazard('STORM_CELL', 490, 260)}
            className="rounded border border-purple-500/40 bg-purple-500/15 px-2 py-0.5 text-[10px] font-medium text-purple-200 hover:bg-purple-500/30"
          >
            + Inject Central Storm
          </button>
        </div>

        {state.hazards.length === 0 ? (
          <p className="rounded-lg border border-slate-800 bg-slate-900/50 p-3 text-xs text-slate-400">
            No active weather hazards. All corridors nominal.
          </p>
        ) : (
          <ul className="space-y-2">
            {state.hazards.map((h) => (
              <li
                key={h.id}
                className="rounded-xl border border-slate-800 bg-slate-900/60 p-2.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-100">{h.name}</span>
                  <button
                    type="button"
                    onClick={() => onRemoveHazard(h.id)}
                    title="Clear hazard"
                    aria-label={`Clear hazard ${h.name}`}
                    className="inline-flex min-h-7 min-w-7 items-center justify-center rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
                <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-slate-400">
                  <span>{h.type}</span>
                  <span>Sev {Math.round(h.severity * 100)}%</span>
                  <span>{h.windKnots} kt</span>
                  <span>{h.affectedEdgeIds.length} roads</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Corridor Health Breakdown */}
      <section aria-labelledby="corridor-health-heading" className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
        <h3
          id="corridor-health-heading"
          className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-300"
        >
          Corridor Network Status ({state.edges.length} links)
        </h3>
        <div className="grid grid-cols-4 gap-1.5 text-center font-mono text-[10px]">
          <div className="rounded bg-[#070b14] p-1.5">
            <div className="text-slate-400">OPEN</div>
            <div className="text-sm font-bold text-emerald-300">{openCount}</div>
          </div>
          <div className="rounded bg-[#070b14] p-1.5">
            <div className="text-slate-400">CONGEST</div>
            <div className="text-sm font-bold text-amber-300">{congestedCount}</div>
          </div>
          <div className="rounded bg-[#070b14] p-1.5">
            <div className="text-slate-400">FLOODED</div>
            <div className="text-sm font-bold text-sky-300">{floodedCount}</div>
          </div>
          <div className="rounded bg-[#070b14] p-1.5">
            <div className="text-slate-400">BLOCKED</div>
            <div className="text-sm font-bold text-rose-300">{blockedCount}</div>
          </div>
        </div>
      </section>

      {/* Throughput Chart */}
      <section aria-labelledby="throughput-heading" className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
        <div className="mb-2 flex items-center justify-between">
          <h3
            id="throughput-heading"
            className="text-xs font-bold uppercase tracking-wider text-slate-300"
          >
            Swarm Throughput &amp; Risk Trend
          </h3>
          <span className="font-mono text-[10px] text-emerald-300">
            Avg Resp {state.metrics.avgResponseMinutes}m
          </span>
        </div>
        <ThroughputSparkline history={state.metrics.throughputHistory} />
        <div className="mt-2 grid grid-cols-3 gap-2 text-center font-mono text-[10px]">
          <div className="rounded bg-[#070b14] p-1.5">
            <div className="text-slate-400">FULFILLED</div>
            <div className="text-sm font-bold text-emerald-300">
              {state.metrics.fulfillmentRatePct}%
            </div>
          </div>
          <div className="rounded bg-[#070b14] p-1.5">
            <div className="text-slate-400">UNITS DELIV</div>
            <div className="text-sm font-bold text-cyan-300">
              {state.metrics.totalUnitsDelivered}
            </div>
          </div>
          <div className="rounded bg-[#070b14] p-1.5">
            <div className="text-slate-400">NET HEALTH</div>
            <div className="text-sm font-bold text-amber-300">
              {state.metrics.networkHealthPct}%
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function ThroughputSparkline({
  history,
}: {
  history: SimulationState['metrics']['throughputHistory'];
}) {
  if (history.length < 2) {
    return (
      <div className="flex h-24 items-center justify-center text-[11px] text-slate-400">
        Collecting live swarm telemetry...
      </div>
    );
  }

  const w = 320;
  const h = 88;
  const maxDel = Math.max(5, ...history.map((p) => p.delivered));
  const pointsDel = history
    .map((p, idx) => {
      const x = (idx / Math.max(1, history.length - 1)) * w;
      const y = h - 8 - (p.delivered / maxDel) * (h - 16);
      return `${x},${y}`;
    })
    .join(' ');

  const pointsRisk = history
    .map((p, idx) => {
      const x = (idx / Math.max(1, history.length - 1)) * w;
      const y = h - 8 - (p.risk / 100) * (h - 16);
      return `${x},${y}`;
    })
    .join(' ');

  const latest = history[history.length - 1];

  return (
    <svg
      role="img"
      aria-label={`Swarm throughput trend over ${history.length} ticks: ${latest.delivered} deliveries, ${latest.risk}% average corridor risk`}
      viewBox={`0 0 ${w} ${h}`}
      className="h-24 w-full rounded bg-[#070b14]"
    >
      <title>Swarm Deliveries and Corridor Risk Trend</title>
      <desc>
        Line chart comparing cumulative deliveries ({latest.delivered}) and average corridor risk ({latest.risk}%) over {history.length} ticks.
      </desc>
      <polyline fill="none" stroke="#10b981" strokeWidth="2" points={pointsDel} />
      <polyline
        fill="none"
        stroke="#f59e0b"
        strokeWidth="1.5"
        strokeDasharray="4 3"
        points={pointsRisk}
      />
      <text x="8" y="14" fill="#34d399" fontSize="9">
        ● Deliveries
      </text>
      <text x="78" y="14" fill="#fbbf24" fontSize="9">
        -- Avg Corridor Risk
      </text>
    </svg>
  );
}
