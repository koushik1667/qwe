import {
  CloudLightning,
  Eye,
  EyeOff,
  Mountain,
  MousePointer,
  Plane,
  Waves,
} from 'lucide-react';
import type { HazardType, MapNode } from '@shared/types.js';

interface MapToolbarProps {
  mapMode: 'inspect' | HazardType;
  setMapMode: (mode: 'inspect' | HazardType) => void;
  deployNodeId: string;
  setDeployNodeId: (id: string) => void;
  nodes: MapNode[];
  onDeployAtNode: (type: HazardType, nodeId: string) => void;
  showAirCorridors: boolean;
  onToggleAirCorridors: () => void;
  showLabels: boolean;
  onToggleLabels: () => void;
}

export function MapToolbar({
  mapMode,
  setMapMode,
  deployNodeId,
  setDeployNodeId,
  nodes,
  onDeployAtNode,
  showAirCorridors,
  onToggleAirCorridors,
  showLabels,
  onToggleLabels,
}: MapToolbarProps) {
  return (
    <div className="z-10 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-[#0a101b]/90 px-3 py-2 backdrop-blur">
      <div role="group" aria-label="Map interaction mode" className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          Map Mode:
        </span>
        <ToolBtn
          active={mapMode === 'inspect'}
          onClick={() => setMapMode('inspect')}
          icon={<MousePointer className="h-3.5 w-3.5" aria-hidden="true" />}
          label="Inspect"
        />
        <ToolBtn
          active={mapMode === 'FLOOD'}
          onClick={() => setMapMode(mapMode === 'FLOOD' ? 'inspect' : 'FLOOD')}
          icon={<Waves className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />}
          label="+ Flood"
          danger
        />
        <ToolBtn
          active={mapMode === 'STORM_CELL'}
          onClick={() => setMapMode(mapMode === 'STORM_CELL' ? 'inspect' : 'STORM_CELL')}
          icon={<CloudLightning className="h-3.5 w-3.5 text-purple-400" aria-hidden="true" />}
          label="+ Storm"
          danger
        />
        <ToolBtn
          active={mapMode === 'LANDSLIDE'}
          onClick={() => setMapMode(mapMode === 'LANDSLIDE' ? 'inspect' : 'LANDSLIDE')}
          icon={<Mountain className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />}
          label="+ Landslide"
          danger
        />

        {mapMode !== 'inspect' && (
          <div
            role="region"
            aria-label="Keyboard hazard deployment"
            className="ml-1 flex flex-wrap items-center gap-1.5 rounded bg-rose-950/60 px-2 py-0.5 text-[11px] text-rose-200"
          >
            <span role="status">Click map or pick sector for {mapMode.replace('_', ' ')}:</span>
            <label htmlFor="hazard-sector-select" className="sr-only">
              Target sector for hazard deployment
            </label>
            <select
              id="hazard-sector-select"
              value={deployNodeId}
              onChange={(e) => setDeployNodeId(e.target.value)}
              className="rounded border border-rose-500/40 bg-[#070b14] px-1.5 py-0.5 text-[11px] text-slate-100"
            >
              {nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => onDeployAtNode(mapMode, deployNodeId)}
              className="rounded bg-rose-500/35 px-2 py-0.5 text-[11px] font-semibold text-rose-100 hover:bg-rose-500/50"
            >
              Deploy Here
            </button>
            <button
              type="button"
              onClick={() => setMapMode('inspect')}
              aria-label="Cancel hazard placement"
              className="rounded border border-rose-500/40 px-1.5 py-0.5 text-[11px] text-rose-200 hover:bg-rose-900/50"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          aria-pressed={showAirCorridors}
          onClick={onToggleAirCorridors}
          className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] transition ${
            showAirCorridors
              ? 'border-purple-500/40 bg-purple-500/15 text-purple-200'
              : 'border-slate-800 bg-slate-900 text-slate-400'
          }`}
        >
          <Plane className="h-3 w-3" aria-hidden="true" />
          Air Lanes
        </button>
        <button
          type="button"
          aria-pressed={showLabels}
          onClick={onToggleLabels}
          className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] transition ${
            showLabels
              ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200'
              : 'border-slate-800 bg-slate-900 text-slate-400'
          }`}
        >
          {showLabels ? (
            <Eye className="h-3 w-3" aria-hidden="true" />
          ) : (
            <EyeOff className="h-3 w-3" aria-hidden="true" />
          )}
          Labels
        </button>
      </div>
    </div>
  );
}

function ToolBtn({
  active,
  onClick,
  icon,
  label,
  danger,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition ${
        active
          ? danger
            ? 'border-rose-500/60 bg-rose-500/20 text-rose-100'
            : 'border-cyan-500/60 bg-cyan-500/20 text-cyan-100'
          : 'border-slate-800 bg-slate-900/90 text-slate-300 hover:border-slate-700 hover:text-white'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
