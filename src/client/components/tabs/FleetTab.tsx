import { PackageCheck, Plane, Truck } from 'lucide-react';
import type { SimulationState } from '@shared/types.js';
import { SUPPLY_META } from '@shared/types.js';
import type { SelectedEntity } from '../EntityInspector.js';

interface FleetTabProps {
  state: SimulationState;
  selected: SelectedEntity;
  onSelect: (entity: SelectedEntity) => void;
}

export function FleetTab({ state, selected, onSelect }: FleetTabProps) {
  return (
    <div className="space-y-4">
      <section aria-labelledby="fleet-list-heading" className="space-y-2">
        <h2
          id="fleet-list-heading"
          className="text-xs font-bold uppercase tracking-wider text-slate-300"
        >
          Autonomous Fleet ({state.vehicles.length} Units)
        </h2>
        {state.vehicles.map((v) => {
          const isSel = selected?.kind === 'vehicle' && selected.id === v.id;
          return (
            <button
              key={v.id}
              type="button"
              aria-pressed={isSel}
              onClick={() => onSelect({ kind: 'vehicle', id: v.id })}
              className={`w-full rounded-xl border p-2.5 text-left transition ${
                isSel
                  ? 'border-cyan-400 bg-slate-900'
                  : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {v.capability === 'air' ? (
                    <Plane className="h-3.5 w-3.5 text-purple-400" aria-hidden="true" />
                  ) : (
                    <Truck className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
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
                <span>
                  Cargo: {v.cargoUnits}/{v.capacity}u
                </span>
                <span>Fuel: {Math.round(v.fuelPct)}%</span>
                <span>ETA: {v.etaMinutes > 0 ? `${v.etaMinutes}m` : '—'}</span>
                <span>Deliv: {v.deliveriesCompleted}</span>
              </div>
            </button>
          );
        })}
      </section>

      <section aria-labelledby="orders-list-heading" className="space-y-2">
        <h3
          id="orders-list-heading"
          className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300"
        >
          <PackageCheck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
          Relief Orders ({state.orders.length})
        </h3>
        <ul className="space-y-1.5">
          {state.orders.slice(0, 18).map((o) => (
            <li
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
                  {o.vehicleCallsign
                    ? `${o.vehicleCallsign} (${o.supplierName?.split(' ')[0]})`
                    : 'Pending assignment'}
                </span>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
