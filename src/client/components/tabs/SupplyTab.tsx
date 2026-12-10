import { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import type { PriorityLevel, SimulationState, SupplyCategory } from '@shared/types.js';
import { PRIORITY_LEVELS, SUPPLY_CATEGORIES, SUPPLY_META } from '@shared/types.js';
import type { SelectedEntity } from '../EntityInspector.js';

interface SupplyTabProps {
  state: SimulationState;
  selected: SelectedEntity;
  onSelect: (entity: SelectedEntity) => void;
  onCreateOrder: (payload: {
    demandZoneId: string;
    category: SupplyCategory;
    quantity: number;
    priority: PriorityLevel;
  }) => void;
}

export function SupplyTab({ state, selected, onSelect, onCreateOrder }: SupplyTabProps) {
  const [sosZone, setSosZone] = useState(state.demandZones[0]?.id ?? 'DEM-HOSP');
  const [sosCat, setSosCat] = useState<SupplyCategory>('medical');
  const [sosQty, setSosQty] = useState(60);
  const [sosPriority, setSosPriority] = useState<PriorityLevel>('CRITICAL');

  return (
    <div className="space-y-4">
      {/* Inject SOS Request */}
      <section aria-labelledby="sos-composer-heading" className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
        <h2
          id="sos-composer-heading"
          className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-300"
        >
          <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
          Inject Emergency Relief Request
        </h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onCreateOrder({
              demandZoneId: sosZone,
              category: sosCat,
              quantity: sosQty,
              priority: sosPriority,
            });
          }}
        >
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <label htmlFor="sos-zone" className="mb-1 block text-[10px] font-medium text-slate-400">
                Target Zone
              </label>
              <select
                id="sos-zone"
                value={sosZone}
                onChange={(e) => setSosZone(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#070b14] px-2 py-1.5 text-slate-100"
              >
                {state.demandZones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="sos-category" className="mb-1 block text-[10px] font-medium text-slate-400">
                Supply Type
              </label>
              <select
                id="sos-category"
                value={sosCat}
                onChange={(e) => setSosCat(e.target.value as SupplyCategory)}
                className="w-full rounded-lg border border-slate-700 bg-[#070b14] px-2 py-1.5 text-slate-100"
              >
                {SUPPLY_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {SUPPLY_META[cat].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="sos-qty" className="mb-1 block text-[10px] font-medium text-slate-400">
                Quantity
              </label>
              <input
                id="sos-qty"
                type="number"
                min={10}
                max={110}
                value={sosQty}
                onChange={(e) => setSosQty(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-700 bg-[#070b14] px-2 py-1.5 font-mono text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="sos-priority" className="mb-1 block text-[10px] font-medium text-slate-400">
                Priority
              </label>
              <select
                id="sos-priority"
                value={sosPriority}
                onChange={(e) => setSosPriority(e.target.value as PriorityLevel)}
                className="w-full rounded-lg border border-slate-700 bg-[#070b14] px-2 py-1.5 text-slate-100"
              >
                {PRIORITY_LEVELS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <button
            type="submit"
            className="mt-2.5 w-full rounded-lg bg-rose-500/25 py-1.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/40"
          >
            Dispatch Autonomous Relief Swarm
          </button>
        </form>
      </section>

      {/* Demand Zones */}
      <section aria-labelledby="demand-zones-heading" className="space-y-2">
        <h3
          id="demand-zones-heading"
          className="text-xs font-bold uppercase tracking-wider text-slate-300"
        >
          Demand Zones &amp; Shelters ({state.demandZones.length})
        </h3>
        {state.demandZones.map((zone) => {
          const isSel = selected?.kind === 'demand' && selected.id === zone.id;
          return (
            <button
              key={zone.id}
              type="button"
              aria-pressed={isSel}
              onClick={() => onSelect({ kind: 'demand', id: zone.id })}
              className={`w-full rounded-xl border p-2.5 text-left transition ${
                isSel
                  ? 'border-cyan-400 bg-slate-900'
                  : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-100">
                  {zone.name}
                  {zone.isolated && (
                    <span className="ml-1.5 rounded bg-rose-500/25 px-1 py-0.5 font-mono text-[9px] text-rose-200">
                      ISOLATED
                    </span>
                  )}
                </span>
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
                {SUPPLY_CATEGORIES.map((cat) => {
                  const pct = Math.min(
                    100,
                    Math.round((zone.stock[cat] / Math.max(1, zone.targetStock[cat])) * 100),
                  );
                  return (
                    <div key={cat} className="rounded bg-[#070b14] p-1 text-center">
                      <div className="text-[9px] text-slate-400">{SUPPLY_META[cat].short}</div>
                      <div className="font-mono text-[10px] font-bold text-slate-200">{pct}%</div>
                      <div aria-hidden="true" className="mt-0.5 h-1 w-full overflow-hidden rounded bg-slate-800">
                        <div
                          className="h-full"
                          style={{ width: `${pct}%`, backgroundColor: SUPPLY_META[cat].color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </button>
          );
        })}
      </section>

      {/* Regional Suppliers */}
      <section aria-labelledby="suppliers-heading" className="space-y-2">
        <h3
          id="suppliers-heading"
          className="text-xs font-bold uppercase tracking-wider text-slate-300"
        >
          Regional Supplier Hubs ({state.suppliers.length})
        </h3>
        {state.suppliers.map((sup) => {
          const isSel = selected?.kind === 'supplier' && selected.id === sup.id;
          return (
            <button
              key={sup.id}
              type="button"
              aria-pressed={isSel}
              onClick={() => onSelect({ kind: 'supplier', id: sup.id })}
              className={`w-full rounded-xl border p-2.5 text-left transition ${
                isSel
                  ? 'border-cyan-400 bg-slate-900'
                  : 'border-slate-800 bg-slate-900/60 hover:border-cyan-500/50'
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-cyan-200">{sup.name}</span>
                <span className="font-mono text-[10px] text-slate-400">
                  Flood Risk {sup.floodRisk}%
                </span>
              </div>
              <div className="mt-2 grid grid-cols-5 gap-1.5">
                {SUPPLY_CATEGORIES.map((cat) => (
                  <div key={cat} className="rounded bg-[#070b14] p-1 text-center">
                    <div className="text-[9px] text-slate-400">{SUPPLY_META[cat].short}</div>
                    <div className="font-mono text-[10px] font-bold text-slate-100">
                      {Math.round(sup.inventory[cat] - sup.reserved[cat])}
                    </div>
                  </div>
                ))}
              </div>
            </button>
          );
        })}
      </section>
    </div>
  );
}
