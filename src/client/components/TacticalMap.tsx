import { useMemo, useRef, useState } from 'react';
import {
  CloudLightning,
  Droplets,
  Eye,
  EyeOff,
  Lock,
  Mountain,
  MousePointer,
  Plane,
  PlusCircle,
  ShieldCheck,
  Truck,
  Unlock,
  Warehouse,
  Waves,
  X,
} from 'lucide-react';
import { COASTLINE_POLY_SVG, MAP_HEIGHT, MAP_WIDTH, RIVER_PATH_SVG } from '@shared/mapData.js';
import type {
  DemandZone,
  HazardType,
  MapEdge,
  SimulationState,
  SupplierHub,
  SupplyCategory,
  Vehicle,
  WeatherHazard,
} from '@shared/types.js';
import { SUPPLY_META } from '@shared/types.js';

export type SelectedEntity =
  | { kind: 'vehicle'; id: string }
  | { kind: 'supplier'; id: string }
  | { kind: 'demand'; id: string }
  | { kind: 'edge'; id: string }
  | { kind: 'hazard'; id: string }
  | null;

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
  const [showAirCorridors, setShowAirCorridors] = useState(true);
  const [showLabels, setShowLabels] = useState(true);

  const nodeMap = useMemo(() => new Map(state.nodes.map((n) => [n.id, n])), [state.nodes]);
  const supplierByNode = useMemo(
    () => new Map(state.suppliers.map((s) => [s.nodeId, s])),
    [state.suppliers],
  );
  const demandByNode = useMemo(
    () => new Map(state.demandZones.map((d) => [d.nodeId, d])),
    [state.demandZones],
  );

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (mapMode === 'inspect') return;
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * MAP_WIDTH;
    const y = ((e.clientY - rect.top) / rect.height) * MAP_HEIGHT;
    onSpawnHazard(mapMode, Math.round(x), Math.round(y));
    setMapMode('inspect');
  };

  // Highlighted route edges for active vehicles (or selected vehicle)
  const activeRouteSegments = useMemo(() => {
    const segs: Array<{
      key: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      color: string;
      isSelected: boolean;
      isAir: boolean;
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
          isAir: veh.capability === 'air',
        });
      }
    }
    return segs;
  }, [state.vehicles, selected, nodeMap]);

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#060a11]">
      {/* Map Overlay Toolbar */}
      <div className="z-10 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-[#0a101b]/90 px-3 py-2 backdrop-blur">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Map Mode:
          </span>
          <ToolBtn
            active={mapMode === 'inspect'}
            onClick={() => setMapMode('inspect')}
            icon={<MousePointer className="h-3.5 w-3.5" />}
            label="Inspect"
          />
          <ToolBtn
            active={mapMode === 'FLOOD'}
            onClick={() => setMapMode(mapMode === 'FLOOD' ? 'inspect' : 'FLOOD')}
            icon={<Waves className="h-3.5 w-3.5 text-sky-400" />}
            label="+ Flood"
            danger
          />
          <ToolBtn
            active={mapMode === 'STORM_CELL'}
            onClick={() => setMapMode(mapMode === 'STORM_CELL' ? 'inspect' : 'STORM_CELL')}
            icon={<CloudLightning className="h-3.5 w-3.5 text-purple-400" />}
            label="+ Storm"
            danger
          />
          <ToolBtn
            active={mapMode === 'LANDSLIDE'}
            onClick={() => setMapMode(mapMode === 'LANDSLIDE' ? 'inspect' : 'LANDSLIDE')}
            icon={<Mountain className="h-3.5 w-3.5 text-amber-400" />}
            label="+ Landslide"
            danger
          />
          {mapMode !== 'inspect' && (
            <span className="ml-2 rounded bg-rose-500/20 px-2 py-0.5 text-[11px] font-medium text-rose-200">
              Click anywhere on map to deploy {mapMode.replace('_', ' ')}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowAirCorridors((v) => !v)}
            className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] transition ${
              showAirCorridors
                ? 'border-purple-500/40 bg-purple-500/15 text-purple-200'
                : 'border-slate-800 bg-slate-900 text-slate-400'
            }`}
          >
            <Plane className="h-3 w-3" />
            Air Lanes
          </button>
          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] transition ${
              showLabels
                ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200'
                : 'border-slate-800 bg-slate-900 text-slate-400'
            }`}
          >
            {showLabels ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
            Labels
          </button>
        </div>
      </div>

      {/* Main SVG Tactical Theater */}
      <div className="relative flex-1 overflow-hidden p-2">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
          onClick={handleSvgClick}
          className={`h-full w-full rounded-xl border border-slate-800/80 bg-[#080e19] shadow-inner ${
            mapMode !== 'inspect' ? 'cursor-crosshair' : 'cursor-default'
          }`}
          preserveAspectRatio="xMidYMid meet"
        >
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

          {/* Background grid */}
          <rect width={MAP_WIDTH} height={MAP_HEIGHT} fill="url(#tacGrid)" />

          {/* Coastal ocean region */}
          <path d={COASTLINE_POLY_SVG} fill="#0a192f" stroke="#1e3a5f" strokeWidth="1.5" />
          <text x="935" y="55" fill="#38bdf8" fillOpacity="0.28" fontSize="11" fontWeight="700" letterSpacing="2">
            EAST BAY
          </text>

          {/* River channel */}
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
          <text x="55" y="242" fill="#38bdf8" fillOpacity="0.35" fontSize="10" fontWeight="600" letterSpacing="2">
            CASCADIA RIVER CORRIDOR
          </text>

          {/* Weather & Hazard Radar Cells */}
          {state.hazards.map((h) => {
            const grad =
              h.type === 'STORM_CELL'
                ? 'url(#stormGrad)'
                : h.type === 'LANDSLIDE' || h.type === 'BRIDGE_FAILURE'
                  ? 'url(#landslideGrad)'
                  : 'url(#floodGrad)';
            const strokeCol =
              h.type === 'STORM_CELL'
                ? '#c084fc'
                : h.type === 'LANDSLIDE' || h.type === 'BRIDGE_FAILURE'
                  ? '#fb923c'
                  : '#38bdf8';
            const isSel = selected?.kind === 'hazard' && selected.id === h.id;

            return (
              <g
                key={h.id}
                onClick={(e) => {
                  if (mapMode !== 'inspect') return;
                  e.stopPropagation();
                  onSelect({ kind: 'hazard', id: h.id });
                }}
                className="cursor-pointer"
              >
                <circle
                  cx={h.x}
                  cy={h.y}
                  r={h.radius}
                  fill={grad}
                  stroke={strokeCol}
                  strokeWidth={isSel ? 2.2 : 1.2}
                  strokeDasharray="6 4"
                  className="animate-radar-pulse"
                />
                <circle
                  cx={h.x}
                  cy={h.y}
                  r={h.radius * 0.45}
                  fill="none"
                  stroke={strokeCol}
                  strokeOpacity="0.45"
                  strokeWidth="1"
                />
                {showLabels && (
                  <g transform={`translate(${h.x}, ${h.y - h.radius + 14})`}>
                    <rect
                      x="-58"
                      y="-9"
                      width="116"
                      height="16"
                      rx="4"
                      fill="#090d16"
                      fillOpacity="0.82"
                      stroke={strokeCol}
                      strokeOpacity="0.5"
                      strokeWidth="0.8"
                    />
                    <text
                      textAnchor="middle"
                      y="2.5"
                      fill={strokeCol}
                      fontSize="9"
                      fontWeight="700"
                    >
                      {h.type.replace('_', ' ')} ({Math.round(h.severity * 100)}%)
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Road & Air Network Edges */}
          {state.edges.map((edge) => {
            if (edge.terrain === 'air_corridor' && !showAirCorridors) return null;
            const from = nodeMap.get(edge.from);
            const to = nodeMap.get(edge.to);
            if (!from || !to) return null;

            const isSel = selected?.kind === 'edge' && selected.id === edge.id;
            const isAir = edge.terrain === 'air_corridor';

            let stroke = isAir ? '#6b21a8' : '#26354d';
            let strokeWidth = isAir ? 1.3 : edge.terrain === 'highway' ? 3.2 : 2.3;
            let dash = isAir ? '4 5' : undefined;

            if (edge.status === 'BLOCKED') {
              stroke = '#ef4444';
              dash = '5 4';
              strokeWidth += 0.8;
            } else if (edge.status === 'FLOODED') {
              stroke = '#0ea5e9';
              dash = '4 4';
              strokeWidth += 0.6;
            } else if (edge.status === 'CONGESTED') {
              stroke = '#f59e0b';
            }

            if (isSel) {
              stroke = '#f8fafc';
              strokeWidth += 1.5;
            }

            const midX = (from.x + to.x) / 2;
            const midY = (from.y + to.y) / 2;

            return (
              <g
                key={edge.id}
                onClick={(e) => {
                  if (mapMode !== 'inspect') return;
                  e.stopPropagation();
                  onSelect({ kind: 'edge', id: edge.id });
                }}
                className="cursor-pointer"
              >
                {/* Invisible wider hit target */}
                <line
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                  stroke="transparent"
                  strokeWidth="12"
                />
                <line
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                  stroke={stroke}
                  strokeWidth={strokeWidth}
                  strokeDasharray={dash}
                  strokeLinecap="round"
                  opacity={isAir ? 0.55 : 0.92}
                />
                {edge.status === 'BLOCKED' && (
                  <g transform={`translate(${midX}, ${midY})`}>
                    <circle r="7" fill="#450a0a" stroke="#ef4444" strokeWidth="1.2" />
                    <path d="M-3,-3 L3,3 M3,-3 L-3,3" stroke="#fca5a5" strokeWidth="1.5" />
                  </g>
                )}
                {edge.status === 'FLOODED' && (
                  <g transform={`translate(${midX}, ${midY})`}>
                    <circle r="6.5" fill="#082f49" stroke="#38bdf8" strokeWidth="1.1" />
                    <text textAnchor="middle" y="3" fill="#7dd3fc" fontSize="8" fontWeight="700">
                      ~
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Active Safe Routes for In-Transit Convoys */}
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

          {/* Map Nodes: Junctions, Suppliers, Demand Zones */}
          {state.nodes.map((node) => {
            if (node.kind === 'junction') {
              return (
                <g key={node.id} transform={`translate(${node.x}, ${node.y})`}>
                  <circle r="4.2" fill="#1e293b" stroke="#64748b" strokeWidth="1.3" />
                  {showLabels && (
                    <text
                      y="-8"
                      textAnchor="middle"
                      fill="#64748b"
                      fontSize="8.5"
                      fontWeight="500"
                    >
                      {node.name}
                    </text>
                  )}
                </g>
              );
            }

            if (node.kind === 'supplier') {
              const sup = supplierByNode.get(node.id);
              const isSel = selected?.kind === 'supplier' && selected.id === sup?.id;
              const totalStock = sup
                ? Object.values(sup.inventory).reduce((a, b) => a + b, 0)
                : 0;
              const totalCap = sup
                ? Object.values(sup.capacity).reduce((a, b) => a + b, 0)
                : 1;
              const pct = Math.round((totalStock / totalCap) * 100);

              return (
                <g
                  key={node.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  onClick={(e) => {
                    if (mapMode !== 'inspect' || !sup) return;
                    e.stopPropagation();
                    onSelect({ kind: 'supplier', id: sup.id });
                  }}
                  className="cursor-pointer"
                >
                  {isSel && <circle r="21" fill="none" stroke="#22d3ee" strokeWidth="2" />}
                  <polygon
                    points="0,-14 13,-7 13,7 0,14 -13,7 -13,-7"
                    fill="#082f49"
                    stroke="#22d3ee"
                    strokeWidth="2"
                  />
                  <text textAnchor="middle" y="3.5" fill="#cffafe" fontSize="9.5" fontWeight="800">
                    S
                  </text>
                  {showLabels && (
                    <g transform="translate(0, 25)">
                      <rect
                        x="-58"
                        y="-9"
                        width="116"
                        height="16"
                        rx="4"
                        fill="#09111f"
                        fillOpacity="0.9"
                        stroke="#0891b2"
                        strokeOpacity="0.6"
                        strokeWidth="0.8"
                      />
                      <text textAnchor="middle" y="2.5" fill="#a5f3fc" fontSize="9" fontWeight="700">
                        {node.name.split(' ')[0]} ({pct}%)
                      </text>
                    </g>
                  )}
                </g>
              );
            }

            // Demand Zone
            const dem = demandByNode.get(node.id);
            const isSel = selected?.kind === 'demand' && selected.id === dem?.id;
            const badgeColor =
              dem?.priority === 'CRITICAL'
                ? '#f43f5e'
                : dem?.priority === 'HIGH'
                  ? '#f59e0b'
                  : '#10b981';

            const avgFill = dem
              ? Math.round(
                  (Object.keys(dem.stock) as SupplyCategory[]).reduce(
                    (s, k) => s + Math.min(1, dem.stock[k] / Math.max(1, dem.targetStock[k])),
                    0,
                  ) * 20,
                )
              : 100;

            return (
              <g
                key={node.id}
                transform={`translate(${node.x}, ${node.y})`}
                onClick={(e) => {
                  if (mapMode !== 'inspect' || !dem) return;
                  e.stopPropagation();
                  onSelect({ kind: 'demand', id: dem.id });
                }}
                className="cursor-pointer"
              >
                {dem?.priority === 'CRITICAL' && (
                  <circle
                    r="20"
                    fill="none"
                    stroke="#f43f5e"
                    strokeWidth="1.5"
                    strokeOpacity="0.55"
                    className="animate-radar-pulse"
                  />
                )}
                {isSel && <circle r="22" fill="none" stroke="#f8fafc" strokeWidth="2" />}
                <rect
                  x="-12"
                  y="-12"
                  width="24"
                  height="24"
                  rx="6"
                  fill="#111827"
                  stroke={badgeColor}
                  strokeWidth="2.2"
                />
                <text textAnchor="middle" y="3.5" fill={badgeColor} fontSize="10" fontWeight="800">
                  {dem?.facilityType === 'hospital' ? '+' : '▲'}
                </text>
                {showLabels && (
                  <g transform="translate(0, 25)">
                    <rect
                      x="-62"
                      y="-9"
                      width="124"
                      height="16"
                      rx="4"
                      fill="#0b0f19"
                      fillOpacity="0.92"
                      stroke={badgeColor}
                      strokeOpacity="0.65"
                      strokeWidth="0.9"
                    />
                    <text textAnchor="middle" y="2.5" fill="#f1f5f9" fontSize="9" fontWeight="700">
                      {node.name.split(' ').slice(0, 2).join(' ')} ({avgFill}%)
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Live Moving Vehicles */}
          {state.vehicles.map((veh) => {
            const isSel = selected?.kind === 'vehicle' && selected.id === veh.id;
            const isMoving = veh.status !== 'IDLE';
            const fill =
              veh.status === 'REROUTING'
                ? '#f59e0b'
                : veh.capability === 'air'
                  ? '#c084fc'
                  : veh.capability === 'amphibious'
                    ? '#2dd4bf'
                    : '#38bdf8';

            return (
              <g
                key={veh.id}
                transform={`translate(${veh.x}, ${veh.y})`}
                onClick={(e) => {
                  if (mapMode !== 'inspect') return;
                  e.stopPropagation();
                  onSelect({ kind: 'vehicle', id: veh.id });
                }}
                className="cursor-pointer transition-transform duration-300"
              >
                {isSel && <circle r="17" fill="none" stroke="#ffffff" strokeWidth="2" />}
                {isMoving && (
                  <circle r="13" fill={fill} fillOpacity="0.16" stroke={fill} strokeOpacity="0.45" />
                )}
                <g transform={`rotate(${veh.headingDeg})`}>
                  {veh.capability === 'air' ? (
                    <polygon points="10,0 -7,-6 -4,0 -7,6" fill={fill} stroke="#0f172a" strokeWidth="1.2" />
                  ) : veh.capability === 'amphibious' ? (
                    <polygon points="9,0 4,-6 -8,-6 -8,6 4,6" fill={fill} stroke="#0f172a" strokeWidth="1.2" />
                  ) : (
                    <rect x="-8" y="-5" width="16" height="10" rx="2" fill={fill} stroke="#0f172a" strokeWidth="1.2" />
                  )}
                </g>
                <g transform="translate(0, -14)">
                  <rect
                    x="-30"
                    y="-8"
                    width="60"
                    height="13"
                    rx="3"
                    fill="#020617"
                    fillOpacity="0.88"
                    stroke={fill}
                    strokeOpacity="0.65"
                    strokeWidth="0.7"
                  />
                  <text textAnchor="middle" y="1" fill="#e2e8f0" fontSize="8" fontWeight="700">
                    {veh.callsign}
                  </text>
                </g>
              </g>
            );
          })}
        </svg>

        {/* Map Legend (Top-Left floating pill) */}
        <div className="pointer-events-none absolute left-4 top-4 hidden flex-wrap items-center gap-3 rounded-lg border border-slate-800/80 bg-[#090f1b]/88 px-3 py-1.5 text-[10px] text-slate-300 backdrop-blur sm:flex">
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

        {/* Selected Entity Floating Inspector */}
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

function EntityInspector({
  state,
  selected,
  onClose,
  onRemoveHazard,
  onToggleEdge,
  onQuickOrder,
}: {
  state: SimulationState;
  selected: NonNullable<SelectedEntity>;
  onClose: () => void;
  onRemoveHazard: (id: string) => void;
  onToggleEdge: (id: string) => void;
  onQuickOrder: (demandZoneId: string, category: SupplyCategory) => void;
}) {
  let content: React.ReactNode = null;

  if (selected.kind === 'vehicle') {
    const v: Vehicle | undefined = state.vehicles.find((x) => x.id === selected.id);
    if (v) {
      content = (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Truck className="h-4 w-4 text-cyan-400" />
              <span className="font-semibold text-slate-100">{v.callsign}</span>
              <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] uppercase text-cyan-300">
                {v.capability}
              </span>
            </div>
            <span className="font-mono text-[11px] text-amber-300">{v.status}</span>
          </div>
          <p className="text-[11px] text-slate-400">{v.typeLabel} · Max {v.capacity} units · {v.speedKmh} km/h</p>
          <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-900/80 p-2 font-mono text-[11px]">
            <div>
              <div className="text-[9px] text-slate-400">CARGO</div>
              <div className="text-slate-100">{v.cargoUnits} u</div>
            </div>
            <div>
              <div className="text-[9px] text-slate-400">ETA</div>
              <div className="text-cyan-300">{v.etaMinutes}m</div>
            </div>
            <div>
              <div className="text-[9px] text-slate-400">REROUTES</div>
              <div className="text-amber-300">{v.rerouteCount}</div>
            </div>
          </div>
        </div>
      );
    }
  } else if (selected.kind === 'supplier') {
    const s: SupplierHub | undefined = state.suppliers.find((x) => x.id === selected.id);
    if (s) {
      content = (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Warehouse className="h-4 w-4 text-cyan-400" />
              <span className="font-semibold text-slate-100">{s.name}</span>
            </div>
            <span className="font-mono text-[11px] text-slate-300">Flood Risk {s.floodRisk}%</span>
          </div>
          <div className="space-y-1">
            {(Object.keys(SUPPLY_META) as SupplyCategory[]).map((cat) => (
              <div key={cat} className="flex items-center gap-2 text-[11px]">
                <span className="w-20 text-slate-400">{SUPPLY_META[cat].short}</span>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.min(100, (s.inventory[cat] / s.capacity[cat]) * 100)}%`,
                      backgroundColor: SUPPLY_META[cat].color,
                    }}
                  />
                </div>
                <span className="w-12 text-right font-mono text-slate-200">{Math.round(s.inventory[cat])}</span>
              </div>
            ))}
          </div>
        </div>
      );
    }
  } else if (selected.kind === 'demand') {
    const d: DemandZone | undefined = state.demandZones.find((x) => x.id === selected.id);
    if (d) {
      content = (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-100">{d.name}</span>
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                d.priority === 'CRITICAL'
                  ? 'bg-rose-500/20 text-rose-300'
                  : 'bg-amber-500/20 text-amber-300'
              }`}
            >
              {d.priority}
            </span>
          </div>
          <p className="text-[11px] text-slate-400">
            Population: {d.population.toLocaleString()} · {d.isolated ? 'ISOLATED' : 'Reachable'}
          </p>
          <div className="space-y-1">
            {(Object.keys(SUPPLY_META) as SupplyCategory[]).map((cat) => (
              <div key={cat} className="flex items-center gap-2 text-[11px]">
                <span className="w-12 text-slate-400">{SUPPLY_META[cat].short}</span>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.min(100, (d.stock[cat] / d.targetStock[cat]) * 100)}%`,
                      backgroundColor: SUPPLY_META[cat].color,
                    }}
                  />
                </div>
                <span className="w-14 text-right font-mono text-slate-200">
                  {Math.round(d.stock[cat])}/{d.targetStock[cat]}
                </span>
                <button
                  type="button"
                  title={`Dispatch ${SUPPLY_META[cat].label}`}
                  onClick={() => onQuickOrder(d.id, cat)}
                  className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] text-cyan-200 hover:bg-cyan-500/35"
                >
                  <PlusCircle className="inline h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      );
    }
  } else if (selected.kind === 'edge') {
    const e: MapEdge | undefined = state.edges.find((x) => x.id === selected.id);
    if (e) {
      content = (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-100">{e.name}</span>
            <span className="font-mono text-[11px] text-amber-300">{e.status}</span>
          </div>
          <p className="text-[11px] text-slate-400">
            {e.terrain.replace('_', ' ')} · {e.distanceKm} km · Risk {e.riskScore}/100
          </p>
          <button
            type="button"
            onClick={() => onToggleEdge(e.id)}
            className={`flex w-full items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
              e.manualBlocked
                ? 'bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                : 'bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
            }`}
          >
            {e.manualBlocked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
            {e.manualBlocked ? 'Reopen Corridor' : 'Close Corridor & Force Reroute'}
          </button>
        </div>
      );
    }
  } else if (selected.kind === 'hazard') {
    const h: WeatherHazard | undefined = state.hazards.find((x) => x.id === selected.id);
    if (h) {
      content = (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Droplets className="h-4 w-4 text-sky-400" />
              <span className="font-semibold text-slate-100">{h.name}</span>
            </div>
            <span className="font-mono text-[11px] text-rose-300">{Math.round(h.severity * 100)}%</span>
          </div>
          <p className="text-[11px] text-slate-400">
            Wind {h.windKnots} kt · Rain {h.rainfallMmHr} mm/hr · {h.affectedEdgeIds.length} corridors affected
          </p>
          <button
            type="button"
            onClick={() => onRemoveHazard(h.id)}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-500/20 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Clear Hazard Zone
          </button>
        </div>
      );
    }
  }

  if (!content) return null;

  return (
    <div className="absolute bottom-4 left-4 z-20 w-80 rounded-xl border border-slate-700/80 bg-[#0b1220]/95 p-3 shadow-2xl backdrop-blur-md">
      <button
        type="button"
        onClick={onClose}
        className="absolute right-2.5 top-2.5 rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
      >
        <X className="h-3.5 w-3.5" />
      </button>
      {content}
    </div>
  );
}
