import { useEffect } from 'react';
import {
  Droplets,
  Lock,
  PlusCircle,
  ShieldCheck,
  Truck,
  Unlock,
  Warehouse,
  X,
} from 'lucide-react';
import type {
  DemandZone,
  MapEdge,
  SimulationState,
  SupplierHub,
  SupplyCategory,
  Vehicle,
  WeatherHazard,
} from '@shared/types.js';
import { SUPPLY_CATEGORIES, SUPPLY_META } from '@shared/types.js';

export type SelectedEntity =
  | { kind: 'vehicle'; id: string }
  | { kind: 'supplier'; id: string }
  | { kind: 'demand'; id: string }
  | { kind: 'edge'; id: string }
  | { kind: 'hazard'; id: string }
  | null;

interface EntityInspectorProps {
  state: SimulationState;
  selected: NonNullable<SelectedEntity>;
  onClose: () => void;
  onRemoveHazard: (id: string) => void;
  onToggleEdge: (id: string) => void;
  onQuickOrder: (demandZoneId: string, category: SupplyCategory) => void;
}

function VehicleDetails({ vehicle, state }: { vehicle: Vehicle; state: SimulationState }) {
  const activeOrder = vehicle.activeOrderId
    ? state.orders.find((o) => o.id === vehicle.activeOrderId)
    : undefined;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between pr-6">
        <div className="flex items-center gap-2">
          <Truck className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          <span className="font-semibold text-slate-100">{vehicle.callsign}</span>
          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] uppercase text-cyan-300">
            {vehicle.capability}
          </span>
        </div>
        <span className="font-mono text-[11px] text-amber-300">
          {vehicle.status.replace(/_/g, ' ')}
        </span>
      </div>
      <p className="text-[11px] text-slate-400">
        {vehicle.typeLabel} · Max {vehicle.capacity} units · {vehicle.speedKmh} km/h · Fuel{' '}
        {Math.round(vehicle.fuelPct)}%
      </p>
      {activeOrder && (
        <p className="rounded bg-slate-900/90 px-2 py-1 text-[11px] text-cyan-200">
          Mission {activeOrder.id}: {activeOrder.quantity} {SUPPLY_META[activeOrder.category].short} →{' '}
          {activeOrder.demandZoneName}
        </p>
      )}
      <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-900/80 p-2 font-mono text-[11px]">
        <div>
          <div className="text-[9px] text-slate-400">CARGO</div>
          <div className="text-slate-100">{vehicle.cargoUnits} u</div>
        </div>
        <div>
          <div className="text-[9px] text-slate-400">ETA</div>
          <div className="text-cyan-300">{vehicle.etaMinutes}m</div>
        </div>
        <div>
          <div className="text-[9px] text-slate-400">REROUTES</div>
          <div className="text-amber-300">{vehicle.rerouteCount}</div>
        </div>
      </div>
    </div>
  );
}

function SupplierDetails({ supplier }: { supplier: SupplierHub }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between pr-6">
        <div className="flex items-center gap-2">
          <Warehouse className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          <span className="font-semibold text-slate-100">{supplier.name}</span>
        </div>
        <span className="font-mono text-[11px] text-slate-300">
          Flood Risk {supplier.floodRisk}%
        </span>
      </div>
      <p className="text-[11px] text-slate-400">
        Region: {supplier.region} · Dispatch delay {supplier.dispatchDelayMin}m
      </p>
      <div className="space-y-1">
        {SUPPLY_CATEGORIES.map((cat) => {
          const pct = Math.min(100, Math.round((supplier.inventory[cat] / supplier.capacity[cat]) * 100));
          return (
            <div key={cat} className="flex items-center gap-2 text-[11px]">
              <span className="w-16 text-slate-400">{SUPPLY_META[cat].short}</span>
              <div
                role="progressbar"
                aria-label={`${SUPPLY_META[cat].label} inventory`}
                aria-valuenow={pct}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800"
              >
                <div
                  className="h-full rounded-full"
                  style={{ width: `${pct}%`, backgroundColor: SUPPLY_META[cat].color }}
                />
              </div>
              <span className="w-12 text-right font-mono text-slate-200">
                {Math.round(supplier.inventory[cat])}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function DemandDetails({
  demand,
  onQuickOrder,
}: {
  demand: DemandZone;
  onQuickOrder: (demandZoneId: string, category: SupplyCategory) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between pr-6">
        <span className="font-semibold text-slate-100">{demand.name}</span>
        <span
          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
            demand.priority === 'CRITICAL'
              ? 'bg-rose-500/20 text-rose-300'
              : demand.priority === 'HIGH'
                ? 'bg-amber-500/20 text-amber-300'
                : 'bg-emerald-500/20 text-emerald-300'
          }`}
        >
          {demand.priority}
        </span>
      </div>
      <p className="text-[11px] text-slate-400">
        Population: {demand.population.toLocaleString()} ·{' '}
        {demand.isolated ? (
          <span className="font-semibold text-rose-300">ISOLATED — AIR/AMPHIB NEEDED</span>
        ) : (
          'Reachable'
        )}
      </p>
      <div className="space-y-1">
        {SUPPLY_CATEGORIES.map((cat) => {
          const pct = Math.min(100, Math.round((demand.stock[cat] / demand.targetStock[cat]) * 100));
          return (
            <div key={cat} className="flex items-center gap-2 text-[11px]">
              <span className="w-12 text-slate-400">{SUPPLY_META[cat].short}</span>
              <div
                role="progressbar"
                aria-label={`${SUPPLY_META[cat].label} stock`}
                aria-valuenow={pct}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800"
              >
                <div
                  className="h-full rounded-full"
                  style={{ width: `${pct}%`, backgroundColor: SUPPLY_META[cat].color }}
                />
              </div>
              <span className="w-14 text-right font-mono text-slate-200">
                {Math.round(demand.stock[cat])}/{demand.targetStock[cat]}
              </span>
              <button
                type="button"
                title={`Dispatch ${SUPPLY_META[cat].label}`}
                aria-label={`Dispatch ${SUPPLY_META[cat].label} to ${demand.name}`}
                onClick={() => onQuickOrder(demand.id, cat)}
                className="inline-flex min-h-7 min-w-7 items-center justify-center rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] text-cyan-200 hover:bg-cyan-500/35"
              >
                <PlusCircle className="inline h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function EdgeDetails({
  edge,
  onToggleEdge,
}: {
  edge: MapEdge;
  onToggleEdge: (id: string) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between pr-6">
        <span className="font-semibold text-slate-100">{edge.name}</span>
        <span className="font-mono text-[11px] text-amber-300">{edge.status}</span>
      </div>
      <p className="text-[11px] text-slate-400">
        {edge.terrain.replace('_', ' ')} · {edge.distanceKm} km · Risk {edge.riskScore}/100
      </p>
      <button
        type="button"
        onClick={() => onToggleEdge(edge.id)}
        className={`flex w-full items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
          edge.manualBlocked
            ? 'bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
            : 'bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
        }`}
      >
        {edge.manualBlocked ? (
          <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        {edge.manualBlocked ? 'Reopen Corridor' : 'Close Corridor & Force Reroute'}
      </button>
    </div>
  );
}

function HazardDetails({
  hazard,
  onRemoveHazard,
}: {
  hazard: WeatherHazard;
  onRemoveHazard: (id: string) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between pr-6">
        <div className="flex items-center gap-1.5">
          <Droplets className="h-4 w-4 text-sky-400" aria-hidden="true" />
          <span className="font-semibold text-slate-100">{hazard.name}</span>
        </div>
        <span className="font-mono text-[11px] text-rose-300">
          {Math.round(hazard.severity * 100)}%
        </span>
      </div>
      <p className="text-[11px] text-slate-400">
        Wind {hazard.windKnots} kt · Rain {hazard.rainfallMmHr} mm/hr ·{' '}
        {hazard.affectedEdgeIds.length} corridors affected
      </p>
      <button
        type="button"
        onClick={() => onRemoveHazard(hazard.id)}
        className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-500/20 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30"
      >
        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
        Clear Hazard Zone
      </button>
    </div>
  );
}

export function EntityInspector({
  state,
  selected,
  onClose,
  onRemoveHazard,
  onToggleEdge,
  onQuickOrder,
}: EntityInspectorProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  let content: React.ReactNode = null;
  if (selected.kind === 'vehicle') {
    const v = state.vehicles.find((x) => x.id === selected.id);
    if (v) content = <VehicleDetails vehicle={v} state={state} />;
  } else if (selected.kind === 'supplier') {
    const s = state.suppliers.find((x) => x.id === selected.id);
    if (s) content = <SupplierDetails supplier={s} />;
  } else if (selected.kind === 'demand') {
    const d = state.demandZones.find((x) => x.id === selected.id);
    if (d) content = <DemandDetails demand={d} onQuickOrder={onQuickOrder} />;
  } else if (selected.kind === 'edge') {
    const e = state.edges.find((x) => x.id === selected.id);
    if (e) content = <EdgeDetails edge={e} onToggleEdge={onToggleEdge} />;
  } else if (selected.kind === 'hazard') {
    const h = state.hazards.find((x) => x.id === selected.id);
    if (h) content = <HazardDetails hazard={h} onRemoveHazard={onRemoveHazard} />;
  }

  if (!content) return null;

  return (
    <div
      role="region"
      aria-label="Selected Entity Details"
      aria-live="polite"
      className="absolute bottom-4 left-4 z-20 w-80 max-w-[calc(100%-2rem)] rounded-xl border border-slate-700/80 bg-[#0b1220]/95 p-3 shadow-2xl backdrop-blur-md"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close entity inspector"
        className="absolute right-2 top-2 inline-flex min-h-7 min-w-7 items-center justify-center rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
      {content}
    </div>
  );
}
