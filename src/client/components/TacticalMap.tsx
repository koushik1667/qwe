import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import {
  COASTLINE_POLY_SVG,
  MAP_HEIGHT,
  MAP_WIDTH,
  RIVER_PATH_SVG,
  SCENARIOS,
} from '@shared/mapData.js';
import type { HazardType, SimulationState, SupplyCategory } from '@shared/types.js';
import { EntityInspector, type SelectedEntity } from './EntityInspector.js';
import { MapToolbar } from './map/MapToolbar.js';
import {
  CorridorLayer,
  HazardLayer,
  NodeLayer,
  VehicleLayer,
} from './map/MapLayers.js';

export type { SelectedEntity };

interface TacticalMapProps {
  state: SimulationState;
  selected: SelectedEntity;
  onSelect: (entity: SelectedEntity) => void;
  onSpawnHazard: (type: HazardType, x: number, y: number) => void;
  onRemoveHazard: (id: string) => void;
  onToggleEdge: (id: string) => void;
  onQuickOrder: (demandZoneId: string, category: SupplyCategory) => void;
}

export function TacticalMap({
  state,
  selected,
  onSelect,
  onSpawnHazard,
  onRemoveHazard,
  onToggleEdge,
  onQuickOrder,
}: TacticalMapProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [mapMode, setMapMode] = useState<'inspect' | HazardType>('inspect');
  const [deployNodeId, setDeployNodeId] = useState<string>('J-BR-MID');
  const [showAirCorridors, setShowAirCorridors] = useState(true);
  const [showLabels, setShowLabels] = useState(true);

  useEffect(() => {
    if (mapMode === 'inspect') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMapMode('inspect');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mapMode]);

  const nodeMap = useMemo(() => new Map(state.nodes.map((n) => [n.id, n])), [state.nodes]);
  const supplierByNode = useMemo(
    () => new Map(state.suppliers.map((s) => [s.nodeId, s])),
    [state.suppliers],
  );
  const demandByNode = useMemo(
    () => new Map(state.demandZones.map((d) => [d.nodeId, d])),
    [state.demandZones],
  );
  const isolatedZones = useMemo(
    () => state.demandZones.filter((z) => z.isolated),
    [state.demandZones],
  );

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (mapMode === 'inspect') return;
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const x = ((e.clientX - rect.left) / rect.width) * MAP_WIDTH;
    const y = ((e.clientY - rect.top) / rect.height) * MAP_HEIGHT;
    onSpawnHazard(mapMode, Math.round(x), Math.round(y));
    setMapMode('inspect');
  };

  const handleDeployAtNode = (type: HazardType, nodeId: string) => {
    const target = nodeMap.get(nodeId);
    if (target) onSpawnHazard(type, target.x, target.y);
    setMapMode('inspect');
  };

  const activeRouteSegments = useMemo(() => {
    const segs: Array<{
      key: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      color: string;
      isSelected: boolean;
    }> = [];

    for (const veh of state.vehicles) {
      if (
        veh.status !== 'EN_ROUTE_TO_SUPPLIER' &&
        veh.status !== 'EN_ROUTE_TO_DEMAND' &&
        veh.status !== 'REROUTING'
      ) {
        continue;
      }
      const isSelected = selected?.kind === 'vehicle' && selected.id === veh.id;
      const color =
        veh.status === 'REROUTING'
          ? '#f59e0b'
          : veh.capability === 'air'
            ? '#c084fc'
            : veh.capability === 'amphibious'
              ? '#2dd4bf'
              : '#38bdf8';

      for (let i = veh.routeProgressIdx; i < veh.routeNodeIds.length - 1; i += 1) {
        const from = nodeMap.get(veh.routeNodeIds[i]);
        const to = nodeMap.get(veh.routeNodeIds[i + 1]);
        if (!from || !to) continue;
        segs.push({
          key: `${veh.id}-${i}`,
          x1: i === veh.routeProgressIdx ? veh.x : from.x,
          y1: i === veh.routeProgressIdx ? veh.y : from.y,
          x2: to.x,
          y2: to.y,
          color,
          isSelected,
        });
      }
    }
    return segs;
  }, [state.vehicles, selected, nodeMap]);

  const scenario = SCENARIOS[state.scenarioId];
  const inspectMode = mapMode === 'inspect';

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#060a11]">
      <MapToolbar
        mapMode={mapMode}
        setMapMode={setMapMode}
        deployNodeId={deployNodeId}
        setDeployNodeId={setDeployNodeId}
        nodes={state.nodes}
        onDeployAtNode={handleDeployAtNode}
        showAirCorridors={showAirCorridors}
        onToggleAirCorridors={() => setShowAirCorridors((v) => !v)}
        showLabels={showLabels}
        onToggleLabels={() => setShowLabels((v) => !v)}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/60 bg-[#080e19] px-3 py-1.5 text-[11px]">
        <p className="text-slate-300">
          <strong className="text-cyan-300">{scenario.name}:</strong> {scenario.description}
        </p>
        {isolatedZones.length > 0 && (
          <span
            role="status"
            className="flex items-center gap-1 rounded border border-rose-500/50 bg-rose-950/50 px-2 py-0.5 font-mono text-[10px] font-semibold text-rose-200"
          >
            <AlertTriangle className="h-3 w-3 text-rose-400" aria-hidden="true" />
            {isolatedZones.length} ISOLATED ZONE(S): {isolatedZones.map((z) => z.name).join(', ')}
          </span>
        )}
      </div>

      <div className="relative flex-1 overflow-hidden p-2">
        <svg
          ref={svgRef}
          role="img"
          aria-label={`Tactical disaster map for ${scenario.name}. ${state.hazards.length} active hazards, ${state.metrics.ordersActive} active convoys, ${state.metrics.blockedCorridors} closed corridors.`}
          viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
          onClick={handleSvgClick}
          className={`h-full w-full rounded-xl border border-slate-800/80 bg-[#080e19] shadow-inner ${
            !inspectMode ? 'cursor-crosshair' : 'cursor-default'
          }`}
          preserveAspectRatio="xMidYMid meet"
        >
          <title>AEGIS-SWARM Tactical Logistics Theater</title>
          <desc>
            Interactive disaster map displaying supplier depots, emergency demand zones, road and air
            corridors, weather hazards, and autonomous supply vehicles.
          </desc>
          <defs>
            <pattern id="tacGrid" width="50" height="50" patternUnits="userSpaceOnUse">
              <path d="M 50 0 L 0 0 0 50" fill="none" stroke="#131f33" strokeWidth="0.8" />
            </pattern>
            <radialGradient id="floodGrad" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.44" />
              <stop offset="70%" stopColor="#0284c7" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#0369a1" stopOpacity="0.03" />
            </radialGradient>
            <radialGradient id="stormGrad" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#a855f7" stopOpacity="0.42" />
              <stop offset="65%" stopColor="#7c3aed" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#6d28d9" stopOpacity="0.02" />
            </radialGradient>
            <radialGradient id="landslideGrad" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.45" />
              <stop offset="70%" stopColor="#ea580c" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#dc2626" stopOpacity="0.04" />
            </radialGradient>
          </defs>

          <rect width={MAP_WIDTH} height={MAP_HEIGHT} fill="url(#tacGrid)" />
          <path d={COASTLINE_POLY_SVG} fill="#0a192f" stroke="#1e3a5f" strokeWidth="1.5" />
          <text x="935" y="55" fill="#7dd3fc" fillOpacity="0.55" fontSize="11" fontWeight="700" letterSpacing="2">
            EAST BAY
          </text>
          <path
            d={RIVER_PATH_SVG}
            fill="none"
            stroke="#0c4a6e"
            strokeWidth="20"
            strokeLinecap="round"
            opacity="0.55"
          />
          <path
            d={RIVER_PATH_SVG}
            fill="none"
            stroke="#0284c7"
            strokeWidth="6"
            strokeLinecap="round"
            opacity="0.45"
          />
          <text x="55" y="242" fill="#7dd3fc" fillOpacity="0.65" fontSize="10" fontWeight="600" letterSpacing="2">
            CASCADIA RIVER CORRIDOR
          </text>

          <HazardLayer
            hazards={state.hazards}
            selected={selected}
            inspectMode={inspectMode}
            showLabels={showLabels}
            onSelect={onSelect}
          />
          <CorridorLayer
            edges={state.edges}
            nodeMap={nodeMap}
            selected={selected}
            inspectMode={inspectMode}
            showAirCorridors={showAirCorridors}
            onSelect={onSelect}
          />

          {activeRouteSegments.map((seg) => (
            <line
              key={seg.key}
              x1={seg.x1}
              y1={seg.y1}
              x2={seg.x2}
              y2={seg.y2}
              stroke={seg.color}
              strokeWidth={seg.isSelected ? 4 : 2.6}
              strokeDasharray="7 5"
              strokeLinecap="round"
              opacity={seg.isSelected ? 1 : 0.78}
              className="animate-route-dash pointer-events-none"
            />
          ))}

          <NodeLayer
            nodes={state.nodes}
            supplierByNode={supplierByNode}
            demandByNode={demandByNode}
            selected={selected}
            inspectMode={inspectMode}
            showLabels={showLabels}
            onSelect={onSelect}
          />
          <VehicleLayer
            vehicles={state.vehicles}
            selected={selected}
            inspectMode={inspectMode}
            onSelect={onSelect}
          />
        </svg>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-4 top-4 hidden flex-wrap items-center gap-3 rounded-lg border border-slate-800/80 bg-[#090f1b]/90 px-3 py-1.5 text-[10px] text-slate-300 backdrop-blur sm:flex"
        >
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-cyan-400" /> Depot
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" /> Critical Zone
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-3 rounded-sm bg-sky-400" /> Truck
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-3 rounded-sm bg-teal-400" /> Amphibious
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-3 rounded-sm bg-purple-400" /> VTOL Drone
          </span>
          <span className="flex items-center gap-1">
            <span className="h-0.5 w-3 bg-rose-500" /> Blocked
          </span>
        </div>

        {selected && (
          <EntityInspector
            state={state}
            selected={selected}
            onClose={() => onSelect(null)}
            onRemoveHazard={onRemoveHazard}
            onToggleEdge={onToggleEdge}
            onQuickOrder={onQuickOrder}
          />
        )}
      </div>
    </div>
  );
}
