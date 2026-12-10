import type {
  DemandZone,
  MapEdge,
  MapNode,
  SupplierHub,
  SupplyCategory,
  Vehicle,
  WeatherHazard,
} from '@shared/types.js';
import type { SelectedEntity } from '../EntityInspector.js';

function handleEntityKeyDown(e: React.KeyboardEvent, action: () => void) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    e.stopPropagation();
    action();
  }
}

export function HazardLayer({
  hazards,
  selected,
  inspectMode,
  showLabels,
  onSelect,
}: {
  hazards: WeatherHazard[];
  selected: SelectedEntity;
  inspectMode: boolean;
  showLabels: boolean;
  onSelect: (entity: SelectedEntity) => void;
}) {
  return (
    <>
      {hazards.map((h) => {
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
          if (inspectMode) onSelect({ kind: 'hazard', id: h.id });
        };

        return (
          <g
            key={h.id}
            role="button"
            tabIndex={inspectMode ? 0 : -1}
            aria-label={`Hazard ${h.name}, ${h.type.replace('_', ' ')}, severity ${Math.round(h.severity * 100)}%`}
            aria-pressed={isSel}
            onClick={(e) => {
              if (!inspectMode) return;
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
    </>
  );
}

export function CorridorLayer({
  edges,
  nodeMap,
  selected,
  inspectMode,
  showAirCorridors,
  onSelect,
}: {
  edges: MapEdge[];
  nodeMap: Map<string, MapNode>;
  selected: SelectedEntity;
  inspectMode: boolean;
  showAirCorridors: boolean;
  onSelect: (entity: SelectedEntity) => void;
}) {
  return (
    <>
      {edges.map((edge) => {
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
          if (inspectMode) onSelect({ kind: 'edge', id: edge.id });
        };

        return (
          <g
            key={edge.id}
            role="button"
            tabIndex={inspectMode ? 0 : -1}
            aria-label={`Corridor ${edge.name}, ${edge.terrain.replace('_', ' ')}, status ${edge.status}, risk ${edge.riskScore}`}
            aria-pressed={isSel}
            onClick={(e) => {
              if (!inspectMode) return;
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
    </>
  );
}

export function NodeLayer({
  nodes,
  supplierByNode,
  demandByNode,
  selected,
  inspectMode,
  showLabels,
  onSelect,
}: {
  nodes: MapNode[];
  supplierByNode: Map<string, SupplierHub>;
  demandByNode: Map<string, DemandZone>;
  selected: SelectedEntity;
  inspectMode: boolean;
  showLabels: boolean;
  onSelect: (entity: SelectedEntity) => void;
}) {
  return (
    <>
      {nodes.map((node) => {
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
            if (inspectMode && sup) onSelect({ kind: 'supplier', id: sup.id });
          };

          return (
            <g
              key={node.id}
              role="button"
              tabIndex={inspectMode && sup ? 0 : -1}
              aria-label={`Supplier depot ${node.name}, inventory ${pct}%`}
              aria-pressed={isSel}
              transform={`translate(${node.x}, ${node.y})`}
              onClick={(e) => {
                if (!inspectMode || !sup) return;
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
          if (inspectMode && dem) onSelect({ kind: 'demand', id: dem.id });
        };

        return (
          <g
            key={node.id}
            role="button"
            tabIndex={inspectMode && dem ? 0 : -1}
            aria-label={`Demand zone ${node.name}, priority ${dem?.priority ?? 'MODERATE'}, supply fill ${avgFill}%`}
            aria-pressed={isSel}
            transform={`translate(${node.x}, ${node.y})`}
            onClick={(e) => {
              if (!inspectMode || !dem) return;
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
    </>
  );
}

export function VehicleLayer({
  vehicles,
  selected,
  inspectMode,
  onSelect,
}: {
  vehicles: Vehicle[];
  selected: SelectedEntity;
  inspectMode: boolean;
  onSelect: (entity: SelectedEntity) => void;
}) {
  return (
    <>
      {vehicles.map((veh) => {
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
          if (inspectMode) onSelect({ kind: 'vehicle', id: veh.id });
        };

        return (
          <g
            key={veh.id}
            role="button"
            tabIndex={inspectMode ? 0 : -1}
            aria-label={`Vehicle ${veh.callsign}, ${veh.capability}, status ${veh.status.replace(/_/g, ' ')}`}
            aria-pressed={isSel}
            transform={`translate(${veh.x}, ${veh.y})`}
            onClick={(e) => {
              if (!inspectMode) return;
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
    </>
  );
}
