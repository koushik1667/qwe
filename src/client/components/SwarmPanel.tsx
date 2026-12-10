import { useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  CloudRain,
  Cpu,
  PackageCheck,
  Plane,
  Radio,
  Send,
  ShieldAlert,
  Sparkles,
  Terminal,
  Trash2,
  Truck,
  Warehouse,
} from 'lucide-react';
import type {
  AgentId,
  HazardType,
  PriorityLevel,
  SimulationState,
  SupplyCategory,
} from '@shared/types.js';
import { SUPPLY_META } from '@shared/types.js';
import type { SelectedEntity } from './TacticalMap.js';

interface SwarmPanelProps {
  state: SimulationState;
  selected: SelectedEntity;
  onSelect: (entity: SelectedEntity) => void;
  onCreateOrder: (payload: {
    demandZoneId: string;
    category: SupplyCategory;
    quantity: number;
    priority: PriorityLevel;
  }) => void;
  onSendCommand: (command: string) => Promise<string | undefined>;
  onRemoveHazard: (id: string) => void;
  onSpawnHazard: (type: HazardType, x: number, y: number) => void;
}

type TabId = 'swarm' | 'supply' | 'fleet' | 'analytics';

const AGENT_COLORS: Record<AgentId, string> = {
  WeatherSentinel: 'text-sky-300 border-sky-500/40 bg-sky-500/10',
  DemandTriage: 'text-rose-300 border-rose-500/40 bg-rose-500/10',
  SupplyOptimizer: 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10',
  RouteDispatcher: 'text-amber-300 border-amber-500/40 bg-amber-500/10',
  SwarmOrchestrator: 'text-purple-300 border-purple-500/40 bg-purple-500/10',
};

export function SwarmPanel({
  state,
  selected,
  onSelect,
  onCreateOrder,
  onSendCommand,
  onRemoveHazard,
  onSpawnHazard,
}: SwarmPanelProps) {
  const [tab, setTab] = useState<TabId>('swarm');
  const [msgFilter, setMsgFilter] = useState<'ALL' | 'ALERTS' | 'REROUTES' | 'DISPATCH'>('ALL');
  const [cmdInput, setCmdInput] = useState('');
  const [cmdReply, setCmdReply] = useState<string | null>(null);
  const [submittingCmd, setSubmittingCmd] = useState(false);

  useEffect(() => {
    setCmdReply(null);
  }, [state.scenarioId]);

  // Manual SOS order composer state
  const [sosZone, setSosZone] = useState(state.demandZones[0]?.id ?? 'DEM-HOSP');
  const [sosCat, setSosCat] = useState<SupplyCategory>('medical');
  const [sosQty, setSosQty] = useState(60);
  const [sosPriority, setSosPriority] = useState<PriorityLevel>('CRITICAL');

  const handleCommandSubmit = async (cmdText: string) => {
    const trimmed = cmdText.trim();
    if (!trimmed || submittingCmd) return;
    setSubmittingCmd(true);
    try {
      const reply = await onSendCommand(trimmed);
      if (reply) setCmdReply(reply);
      setCmdInput('');
    } finally {
      setSubmittingCmd(false);
    }
  };

  const filteredMessages = state.messages.filter((m) => {
    if (msgFilter === 'ALL') return true;
    if (msgFilter === 'ALERTS') return m.kind === 'HAZARD_ALERT' || m.kind === 'DEMAND_TRIAGE';
    if (msgFilter === 'REROUTES') return m.kind === 'AUTONOMOUS_REROUTE' || m.kind === 'NEGOTIATION';
    if (msgFilter === 'DISPATCH') return m.kind === 'DISPATCH' || m.kind === 'DELIVERY_COMPLETE';
    return true;
  });

  return (
    <aside className="flex h-full w-full flex-col border-l border-slate-800/90 bg-[#0a0f1a]">
      {/* Tab Navigation */}
      <nav className="grid grid-cols-4 border-b border-slate-800 bg-[#080d16] p-1">
        <TabButton active={tab === 'swarm'} onClick={() => setTab('swarm')} icon={<Bot className="h-3.5 w-3.5" />} label="Swarm" />
        <TabButton active={tab === 'supply'} onClick={() => setTab('supply')} icon={<Warehouse className="h-3.5 w-3.5" />} label="Supply" />
        <TabButton active={tab === 'fleet'} onClick={() => setTab('fleet')} icon={<Truck className="h-3.5 w-3.5" />} label="Fleet" />
        <TabButton active={tab === 'analytics'} onClick={() => setTab('analytics')} icon={<Activity className="h-3.5 w-3.5" />} label="Weather" />
      </nav>

      {/* Tab Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-2.5">
        {tab === 'swarm' && (
          <div className="flex h-full min-h-0 flex-col gap-2.5">
            {/* 5-Agent Swarm Network */}
            <section className="shrink-0">
              <div className="mb-1.5 flex items-center justify-between">
                <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
                  <Cpu className="h-3.5 w-3.5 text-cyan-400" />
                  Collaborative Agent Swarm
                </h2>
                <span className="font-mono text-[10px] text-emerald-400">5/5 ONLINE</span>
              </div>
              <div className="space-y-1">
                {state.agents.map((ag) => (
                  <div
                    key={ag.id}
                    className="rounded-lg border border-slate-800/90 bg-slate-900/60 px-2.5 py-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${AGENT_COLORS[ag.id]}`}
                        >
                          {ag.id}
                        </span>
                        <span className="truncate text-[10px] text-slate-400">{ag.role}</span>
                      </div>
                      <span className="shrink-0 font-mono text-[10px] text-cyan-300">
                        {ag.state} · #{ag.decisionsCount}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-200">{ag.lastAction}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* Agent-to-Agent Comms Bus */}
            <section className="flex min-h-[120px] flex-1 flex-col overflow-hidden rounded-xl border border-slate-800/90 bg-[#070b14]">
              <div className="flex items-center justify-between border-b border-slate-800/80 px-2.5 py-1.5">
                <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  <Radio className="h-3.5 w-3.5 text-emerald-400 animate-pulse" />
                  Swarm Comms Bus
                </span>
                <div className="flex gap-1 text-[10px]">
                  {(['ALL', 'ALERTS', 'REROUTES', 'DISPATCH'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setMsgFilter(f)}
                      className={`rounded px-1.5 py-0.5 transition ${
                        msgFilter === f
                          ? 'bg-cyan-500/20 text-cyan-200 font-semibold'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex-1 space-y-1.5 overflow-y-auto p-2 font-mono text-[11px]">
                {filteredMessages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-md border px-2 py-1.5 ${
                      m.severity === 'critical'
                        ? 'border-rose-500/40 bg-rose-950/25'
                        : m.severity === 'warn'
                          ? 'border-amber-500/35 bg-amber-950/20'
                          : m.severity === 'success'
                            ? 'border-emerald-500/35 bg-emerald-950/20'
                            : 'border-slate-800 bg-slate-900/50'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] text-slate-400">
                      <span>
                        <strong className="text-cyan-300">{m.from}</strong> →{' '}
                        <span className="text-slate-200">{m.to}</span>
                      </span>
                      <span>T+{m.tick}</span>
                    </div>
                    <p className="mt-0.5 font-sans text-[11px] leading-snug text-slate-200">{m.summary}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* Swarm Ops Command Console */}
            <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-2.5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                  <Terminal className="h-3.5 w-3.5" />
                  Swarm Ops Console
                </span>
                <Sparkles className="h-3 w-3 text-cyan-400" />
              </div>

              {cmdReply && (
                <div className="mb-2 rounded-md border border-cyan-500/30 bg-cyan-950/30 px-2 py-1.5 text-[11px] text-cyan-100">
                  {cmdReply}
                </div>
              )}

              <div className="mb-2 flex flex-wrap gap-1">
                {[
                  'sitrep',
                  'send 60 medical to St. Jude',
                  'send 80 water to Riverside',
                  'flood eastport',
                  'reroute',
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleCommandSubmit(preset)}
                    className="rounded border border-slate-700/80 bg-slate-800/80 px-1.5 py-0.5 text-[10px] text-slate-300 transition hover:border-cyan-500/50 hover:text-cyan-200"
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleCommandSubmit(cmdInput);
                }}
                className="flex gap-1.5"
              >
                <input
                  type="text"
                  value={cmdInput}
                  onChange={(e) => setCmdInput(e.target.value)}
                  placeholder='Directive: "send 50 water to Oak Valley"...'
                  className="flex-1 rounded-lg border border-slate-700 bg-[#070b14] px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
                />
                <button
                  type="submit"
                  disabled={submittingCmd}
                  className="flex items-center gap-1 rounded-lg bg-cyan-500/25 px-3 py-1.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/40 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            </section>
          </div>
        )}

        {tab === 'supply' && (
          <div className="space-y-4">
            {/* Inject SOS Request */}
            <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-300">
                <ShieldAlert className="h-3.5 w-3.5" />
                Inject Emergency Relief Request
              </h3>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <select
                  aria-label="Target Relief Zone"
                  value={sosZone}
                  onChange={(e) => setSosZone(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-[#070b14] px-2 py-1.5 text-slate-100 outline-none"
                >
                  {state.demandZones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Supply Category"
                  value={sosCat}
                  onChange={(e) => setSosCat(e.target.value as SupplyCategory)}
                  className="rounded-lg border border-slate-700 bg-[#070b14] px-2 py-1.5 text-slate-100 outline-none"
                >
                  {(Object.keys(SUPPLY_META) as SupplyCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {SUPPLY_META[cat].label}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={10}
                  max={110}
                  value={sosQty}
                  onChange={(e) => setSosQty(Number(e.target.value))}
                  aria-label="Quantity"
                  className="rounded-lg border border-slate-700 bg-[#070b14] px-2 py-1.5 font-mono text-slate-100 outline-none"
                />
                <select
                  aria-label="Priority"
                  value={sosPriority}
                  onChange={(e) => setSosPriority(e.target.value as PriorityLevel)}
                  className="rounded-lg border border-slate-700 bg-[#070b14] px-2 py-1.5 text-slate-100 outline-none"
                >
                  <option value="CRITICAL">CRITICAL</option>
                  <option value="HIGH">HIGH</option>
                  <option value="MODERATE">MODERATE</option>
                </select>
              </div>
              <button
                type="button"
                onClick={() =>
                  onCreateOrder({
                    demandZoneId: sosZone,
                    category: sosCat,
                    quantity: sosQty,
                    priority: sosPriority,
                  })
                }
                className="mt-2.5 w-full rounded-lg bg-rose-500/25 py-1.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/40"
              >
                Dispatch Autonomous Relief Swarm
              </button>
            </section>

            {/* Demand Zones */}
            <section className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Demand Zones &amp; Shelters ({state.demandZones.length})
              </h3>
              {state.demandZones.map((zone) => {
                const isSel = selected?.kind === 'demand' && selected.id === zone.id;
                return (
                  <div
                    key={zone.id}
                    onClick={() => onSelect({ kind: 'demand', id: zone.id })}
                    className={`cursor-pointer rounded-xl border p-2.5 transition ${
                      isSel
                        ? 'border-cyan-400 bg-slate-900'
                        : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-100">{zone.name}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          zone.priority === 'CRITICAL'
                            ? 'bg-rose-500/20 text-rose-300'
                            : zone.priority === 'HIGH'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        {zone.priority}
                      </span>
                    </div>
                    <div className="mt-2 grid grid-cols-5 gap-1.5">
                      {(Object.keys(SUPPLY_META) as SupplyCategory[]).map((cat) => {
                        const pct = Math.min(
                          100,
                          Math.round((zone.stock[cat] / Math.max(1, zone.targetStock[cat])) * 100),
                        );
                        return (
                          <div key={cat} className="rounded bg-[#070b14] p-1 text-center">
                            <div className="text-[9px] text-slate-400">{SUPPLY_META[cat].short}</div>
                            <div className="font-mono text-[10px] font-bold text-slate-200">{pct}%</div>
                            <div className="mt-0.5 h-1 w-full overflow-hidden rounded bg-slate-800">
                              <div
                                className="h-full"
                                style={{ width: `${pct}%`, backgroundColor: SUPPLY_META[cat].color }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </section>

            {/* Regional Suppliers */}
            <section className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Regional Supplier Hubs ({state.suppliers.length})
              </h3>
              {state.suppliers.map((sup) => (
                <div
                  key={sup.id}
                  onClick={() => onSelect({ kind: 'supplier', id: sup.id })}
                  className="cursor-pointer rounded-xl border border-slate-800 bg-slate-900/60 p-2.5 hover:border-cyan-500/50"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-cyan-200">{sup.name}</span>
                    <span className="font-mono text-[10px] text-slate-400">
                      Flood Risk {sup.floodRisk}%
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-5 gap-1.5">
                    {(Object.keys(SUPPLY_META) as SupplyCategory[]).map((cat) => (
                      <div key={cat} className="rounded bg-[#070b14] p-1 text-center">
                        <div className="text-[9px] text-slate-400">{SUPPLY_META[cat].short}</div>
                        <div className="font-mono text-[10px] font-bold text-slate-100">
                          {Math.round(sup.inventory[cat] - sup.reserved[cat])}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </section>
          </div>
        )}

        {tab === 'fleet' && (
          <div className="space-y-4">
            <section className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Autonomous Fleet ({state.vehicles.length} Units)
              </h3>
              {state.vehicles.map((v) => {
                const isSel = selected?.kind === 'vehicle' && selected.id === v.id;
                return (
                  <div
                    key={v.id}
                    onClick={() => onSelect({ kind: 'vehicle', id: v.id })}
                    className={`cursor-pointer rounded-xl border p-2.5 transition ${
                      isSel
                        ? 'border-cyan-400 bg-slate-900'
                        : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        {v.capability === 'air' ? (
                          <Plane className="h-3.5 w-3.5 text-purple-400" />
                        ) : (
                          <Truck className="h-3.5 w-3.5 text-cyan-400" />
                        )}
                        <span className="text-xs font-semibold text-slate-100">{v.callsign}</span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[9px] uppercase text-slate-300">
                          {v.capability}
                        </span>
                      </div>
                      <span
                        className={`font-mono text-[10px] font-semibold ${
                          v.status === 'IDLE'
                            ? 'text-slate-400'
                            : v.status === 'REROUTING'
                              ? 'text-amber-300'
                              : 'text-emerald-300'
                        }`}
                      >
                        {v.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-slate-400">
                      <span>Cargo: {v.cargoUnits}/{v.capacity}u</span>
                      <span>ETA: {v.etaMinutes > 0 ? `${v.etaMinutes}m` : '—'}</span>
                      <span>Delivered: {v.deliveriesCompleted}</span>
                      <span>Reroutes: {v.rerouteCount}</span>
                    </div>
                  </div>
                );
              })}
            </section>

            <section className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
                <PackageCheck className="h-3.5 w-3.5 text-emerald-400" />
                Relief Orders ({state.orders.length})
              </h3>
              <div className="space-y-1.5">
                {state.orders.slice(0, 18).map((o) => (
                  <div
                    key={o.id}
                    className="rounded-lg border border-slate-800/90 bg-slate-900/50 px-2.5 py-2 text-[11px]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-slate-200">
                        {o.id} · {o.demandZoneName}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                          o.status === 'DELIVERED'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : o.status === 'REROUTED'
                              ? 'bg-amber-500/20 text-amber-300'
                              : o.status === 'QUEUED'
                                ? 'bg-rose-500/20 text-rose-300'
                                : 'bg-cyan-500/20 text-cyan-200'
                        }`}
                      >
                        {o.status}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400">
                      <span>
                        {o.quantity} {SUPPLY_META[o.category].label}
                      </span>
                      <span>
                        {o.vehicleCallsign ? `${o.vehicleCallsign} (${o.supplierName?.split(' ')[0]})` : 'Pending assignment'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {tab === 'analytics' && (
          <div className="space-y-4">
            {/* Active Weather Hazards */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-300">
                  <CloudRain className="h-3.5 w-3.5" />
                  Weather &amp; Hazard Radar ({state.hazards.length})
                </h3>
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
                state.hazards.map((h) => (
                  <div
                    key={h.id}
                    className="rounded-xl border border-slate-800 bg-slate-900/60 p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-100">{h.name}</span>
                      <button
                        type="button"
                        onClick={() => onRemoveHazard(h.id)}
                        title="Clear hazard"
                        className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-slate-400">
                      <span>{h.type}</span>
                      <span>Sev {Math.round(h.severity * 100)}%</span>
                      <span>{h.windKnots} kt</span>
                      <span>{h.affectedEdgeIds.length} roads</span>
                    </div>
                  </div>
                ))
              )}
            </section>

            {/* Throughput Chart */}
            <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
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
                  <div className="text-sm font-bold text-emerald-300">{state.metrics.fulfillmentRatePct}%</div>
                </div>
                <div className="rounded bg-[#070b14] p-1.5">
                  <div className="text-slate-400">UNITS DELIV</div>
                  <div className="text-sm font-bold text-cyan-300">{state.metrics.totalUnitsDelivered}</div>
                </div>
                <div className="rounded bg-[#070b14] p-1.5">
                  <div className="text-slate-400">NET HEALTH</div>
                  <div className="text-sm font-bold text-amber-300">{state.metrics.networkHealthPct}%</div>
                </div>
              </div>
            </section>
          </div>
        )}
      </div>
    </aside>
  );
}

function TabButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition ${
        active
          ? 'bg-cyan-500/20 text-cyan-200 shadow-sm'
          : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function ThroughputSparkline({
  history,
}: {
  history: SimulationState['metrics']['throughputHistory'];
}) {
  if (history.length < 2) {
    return (
      <div className="flex h-24 items-center justify-center text-[11px] text-slate-500">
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

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-24 w-full rounded bg-[#070b14]">
      <polyline fill="none" stroke="#10b981" strokeWidth="2" points={pointsDel} />
      <polyline fill="none" stroke="#f59e0b" strokeWidth="1.5" strokeDasharray="4 3" points={pointsRisk} />
      <text x="8" y="14" fill="#10b981" fontSize="9">
        ● Deliveries
      </text>
      <text x="78" y="14" fill="#f59e0b" fontSize="9">
        -- Avg Corridor Risk
      </text>
    </svg>
  );
}
