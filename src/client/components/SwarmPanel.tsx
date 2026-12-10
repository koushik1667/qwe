import { useRef, useState } from 'react';
import { Activity, Bot, Truck, Warehouse } from 'lucide-react';
import type {
  HazardType,
  PriorityLevel,
  SimulationState,
  SupplyCategory,
} from '@shared/types.js';
import type { SelectedEntity } from './EntityInspector.js';
import { SwarmOverviewTab } from './tabs/SwarmOverviewTab.js';
import { SupplyTab } from './tabs/SupplyTab.js';
import { FleetTab } from './tabs/FleetTab.js';
import { WeatherTab } from './tabs/WeatherTab.js';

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

const TABS: ReadonlyArray<{ id: TabId; label: string; icon: React.ReactNode }> = [
  { id: 'swarm', label: 'Swarm', icon: <Bot className="h-3.5 w-3.5" aria-hidden="true" /> },
  { id: 'supply', label: 'Supply', icon: <Warehouse className="h-3.5 w-3.5" aria-hidden="true" /> },
  { id: 'fleet', label: 'Fleet', icon: <Truck className="h-3.5 w-3.5" aria-hidden="true" /> },
  { id: 'analytics', label: 'Weather', icon: <Activity className="h-3.5 w-3.5" aria-hidden="true" /> },
];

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
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    let nextIdx = idx;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % TABS.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = TABS.length - 1;
    else return;

    e.preventDefault();
    setTab(TABS[nextIdx].id);
    tabRefs.current[nextIdx]?.focus();
  };

  return (
    <aside
      aria-label="Swarm Command and Telemetry Panel"
      className="flex h-full w-full flex-col border-l border-slate-800/90 bg-[#0a0f1a]"
    >
      <div
        role="tablist"
        aria-label="Command panel sections"
        className="grid grid-cols-4 border-b border-slate-800 bg-[#080d16] p-1"
      >
        {TABS.map((t, idx) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              id={`tab-${t.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`panel-${t.id}`}
              tabIndex={active ? 0 : -1}
              onClick={() => setTab(t.id)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition ${
                active
                  ? 'bg-cyan-500/20 text-cyan-200 shadow-sm'
                  : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          );
        })}
      </div>

      <div
        id={`panel-${tab}`}
        role="tabpanel"
        aria-labelledby={`tab-${tab}`}
        tabIndex={0}
        className="min-h-0 flex-1 overflow-y-auto p-2.5"
      >
        {tab === 'swarm' && (
          <SwarmOverviewTab state={state} onSendCommand={onSendCommand} />
        )}
        {tab === 'supply' && (
          <SupplyTab
            state={state}
            selected={selected}
            onSelect={onSelect}
            onCreateOrder={onCreateOrder}
          />
        )}
        {tab === 'fleet' && (
          <FleetTab state={state} selected={selected} onSelect={onSelect} />
        )}
        {tab === 'analytics' && (
          <WeatherTab
            state={state}
            onRemoveHazard={onRemoveHazard}
            onSpawnHazard={onSpawnHazard}
          />
        )}
      </div>
    </aside>
  );
}
