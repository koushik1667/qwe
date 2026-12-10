import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CloudLightning,
  Eye,
  EyeOff,
  Mountain,
  MousePointer,
  Plane,
  Waves,
} from 'lucide-react';
import {
  COASTLINE_POLY_SVG,
  MAP_HEIGHT,
  MAP_WIDTH,
  RIVER_PATH_SVG,
  SCENARIOS,
} from '@shared/mapData.js';
import type {
  HazardType,
  SimulationState,
  SupplyCategory,
} from '@shared/types.js';
import { EntityInspector, type SelectedEntity } from './EntityInspector.js';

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

function handleEntityKeyDown(e: React.KeyboardEvent, action: () => void) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    e.stopPropagation();
    action();
  }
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

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#060a11]">
      {/* Map Overlay Toolbar */}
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
                {state.nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  const target = nodeMap.get(deployNodeId);
                  if (target) onSpawnHazard(mapMode, target.x, target.y);
                  setMapMode('inspect');
                }}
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
            onClick={() => setShowAirCorridors((v) => !v)}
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
            onClick={() => setShowLabels((v) => !v)}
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

      {/* Scenario Briefing & Isolation Banner */}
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

      {/* Main SVG Tactical Theater */}
      <div className="relative flex-1 overflow-hidden p-2">
        <svg
          ref={svgRef}
          role="img"
          aria-label={`Tactical disaster map for ${scenario.name}. ${state.hazards.length} active hazards, ${state.metrics.ordersActive} active convoys, ${state.metrics.blockedCorridors} closed corridors.`}
          viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
          onClick={handleSvgClick}
          className={`h-full w-full rounded-xl border border-slate-800/80 bg-[#080e19] shadow-inner ${
            mapMode !== 'inspect' ? 'cursor-crosshair' : 'cursor-default'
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
            const selectHazard = () => {
              if (mapMode === 'inspect') onSelect({ kind: 'hazard', id: h.id });
            };

            return (
              <g
                key={h.id}
                role="button"
                tabIndex={mapMode === 'inspect' ? 0 : -1}
                aria-label={`Hazard ${h.name}, ${h.type.replace('_', ' ')}, severity ${Math.round(h.severity * 100)}%`}
                aria-pressed={isSel}
                onClick={(e) => {
                  if (mapMode !== 'inspect') return;
                  e.stopPropagation();
                  selectHazard();
                }}
                onKeyDown={(e) => handleEntityKeyDown(e, selectHazard)}
                className="tac-entity cursor-pointer"
              >
                <title>{`${h.name} (${Math.round(h.severity * 100)}% severity)`}</title>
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
                      fillOpacity="0.88"
                      stroke={strokeCol}
                      strokeOpacity="0.55"
                      strokeWidth="0.8"
                    />
                    <text textAnchor="middle" y="2.5" fill={strokeCol} fontSize="9" fontWeight="700">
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
            const selectEdge = () => {
              if (mapMode === 'inspect') onSelect({ kind: 'edge', id: edge.id });
            };

            return (
              <g
                key={edge.id}
                role="button"
                tabIndex={mapMode === 'inspect' ? 0 : -1}
                aria-label={`Corridor ${edge.name}, ${edge.terrain.replace('_', ' ')}, status ${edge.status}, risk ${edge.riskScore}`}
                aria-pressed={isSel}
                onClick={(e) => {
                  if (mapMode !== 'inspect') return;
                  e.stopPropagation();
                  selectEdge();
                }}
                onKeyDown={(e) => handleEntityKeyDown(e, selectEdge)}
                className="tac-entity cursor-pointer"
              >
                <title>{`${edge.name} (${edge.status} · Risk ${edge.riskScore}/100)`}</title>
                <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="transparent" strokeWidth="12" />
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
                {edge.status === 'CONGESTED' && (
                  <g transform={`translate(${midX}, ${midY})`}>
                    <circle r="6" fill="#451a03" stroke="#f59e0b" strokeWidth="1.1" />
                    <text textAnchor="middle" y="3" fill="#fcd34d" fontSize="8" fontWeight="800">
                      !
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Active Safe Routes */}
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
                  <circle r="4.2" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.3" />
                  {showLabels && (
                    <text y="-8" textAnchor="middle" fill="#94a3b8" fontSize="8.5" fontWeight="500">
                      {node.name}
                    </text>
                  )}
                </g>
              );
            }

            if (node.kind === 'supplier') {
              const sup = supplierByNode.get(node.id);
              const isSel = selected?.kind === 'supplier' && selected.id === sup?.id;
              const totalStock = sup ? Object.values(sup.inventory).reduce((a, b) => a + b, 0) : 0;
              const totalCap = sup ? Object.values(sup.capacity).reduce((a, b) => a + b, 0) : 1;
              const pct = Math.round((totalStock / totalCap) * 100);
              const selectSupplier = () => {
                if (mapMode === 'inspect' && sup) onSelect({ kind: 'supplier', id: sup.id });
              };

              return (
                <g
                  key={node.id}
                  role="button"
                  tabIndex={mapMode === 'inspect' && sup ? 0 : -1}
                  aria-label={`Supplier depot ${node.name}, inventory ${pct}%`}
                  aria-pressed={isSel}
                  transform={`translate(${node.x}, ${node.y})`}
                  onClick={(e) => {
                    if (mapMode !== 'inspect' || !sup) return;
                    e.stopPropagation();
                    selectSupplier();
                  }}
                  onKeyDown={(e) => handleEntityKeyDown(e, selectSupplier)}
                  className="tac-entity cursor-pointer"
                >
                  <title>{`${node.name} (${pct}% stock)`}</title>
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
                        fillOpacity="0.92"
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

            const selectDemand = () => {
              if (mapMode === 'inspect' && dem) onSelect({ kind: 'demand', id: dem.id });
            };

            return (
              <g
                key={node.id}
                role="button"
                tabIndex={mapMode === 'inspect' && dem ? 0 : -1}
                aria-label={`Demand zone ${node.name}, priority ${dem?.priority ?? 'MODERATE'}, supply fill ${avgFill}%`}
                aria-pressed={isSel}
                transform={`translate(${node.x}, ${node.y})`}
                onClick={(e) => {
                  if (mapMode !== 'inspect' || !dem) return;
                  e.stopPropagation();
                  selectDemand();
                }}
                onKeyDown={(e) => handleEntityKeyDown(e, selectDemand)}
                className="tac-entity cursor-pointer"
              >
                <title>{`${node.name} (${dem?.priority ?? 'MODERATE'} · ${avgFill}% stocked)`}</title>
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

            const selectVehicle = () => {
              if (mapMode === 'inspect') onSelect({ kind: 'vehicle', id: veh.id });
            };

            return (
              <g
                key={veh.id}
                role="button"
                tabIndex={mapMode === 'inspect' ? 0 : -1}
                aria-label={`Vehicle ${veh.callsign}, ${veh.capability}, status ${veh.status.replace(/_/g, ' ')}`}
                aria-pressed={isSel}
                transform={`translate(${veh.x}, ${veh.y})`}
                onClick={(e) => {
                  if (mapMode !== 'inspect') return;
                  e.stopPropagation();
                  selectVehicle();
                }}
                onKeyDown={(e) => handleEntityKeyDown(e, selectVehicle)}
                className="tac-entity cursor-pointer transition-transform duration-300"
              >
                <title>{`${veh.callsign} (${veh.status.replace(/_/g, ' ')})`}</title>
                {isSel && <circle r="17" fill="none" stroke="#ffffff" strokeWidth="2" />}
                {veh.status === 'REROUTING' && (
                  <circle r="15" fill="none" stroke="#f59e0b" strokeWidth="1.5" strokeDasharray="3 2" />
                )}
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
                    fillOpacity="0.9"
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

        {/* Map Legend */}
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
