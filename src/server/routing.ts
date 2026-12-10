import type {
  EdgeStatus,
  MapEdge,
  MapNode,
  VehicleCapability,
  WeatherHazard,
} from '../shared/types.js';

export interface RouteResult {
  reachable: boolean;
  pathNodeIds: string[];
  pathEdgeIds: string[];
  totalDistanceKm: number;
  estimatedMinutes: number;
  avgRiskScore: number;
  maxRiskScore: number;
  avoidedHazardIds: string[];
}

export function pointToSegmentDistance(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    return Math.hypot(px - x1, py - y1);
  }
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  return Math.hypot(px - projX, py - projY);
}

/**
 * Evaluates all edges against active weather/disaster hazards, updating
 * each edge's status, riskScore, and affected hazardIds.
 */
export function evaluateNetworkHazards(
  nodes: MapNode[],
  edges: MapEdge[],
  hazards: WeatherHazard[],
): { newlyBlockedEdgeIds: string[]; clearedEdgeIds: string[] } {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const newlyBlockedEdgeIds: string[] = [];
  const clearedEdgeIds: string[] = [];

  for (const h of hazards) {
    h.affectedEdgeIds = [];
  }

  for (const edge of edges) {
    const prevStatus = edge.status;
    const fromNode = nodeMap.get(edge.from);
    const toNode = nodeMap.get(edge.to);
    if (!fromNode || !toNode) continue;

    let maxSeverity = 0;
    let worstStatus: EdgeStatus = 'OPEN';
    const hitHazards: string[] = [];

    if (edge.manualBlocked) {
      worstStatus = 'BLOCKED';
      maxSeverity = 1;
    } else {
      for (const h of hazards) {
        if (!h.active) continue;
        const dist = pointToSegmentDistance(
          h.x,
          h.y,
          fromNode.x,
          fromNode.y,
          toNode.x,
          toNode.y,
        );

        if (dist <= h.radius) {
          // Air corridors only suffer from high-wind storm cells
          if (edge.terrain === 'air_corridor') {
            if (h.type === 'STORM_CELL' && (h.windKnots >= 44 || h.severity >= 0.78)) {
              hitHazards.push(h.id);
              h.affectedEdgeIds.push(edge.id);
              maxSeverity = Math.max(maxSeverity, h.severity);
              worstStatus = 'BLOCKED';
            } else if (h.type === 'STORM_CELL' && h.windKnots >= 30) {
              hitHazards.push(h.id);
              h.affectedEdgeIds.push(edge.id);
              maxSeverity = Math.max(maxSeverity, h.severity * 0.6);
              if (worstStatus === 'OPEN') worstStatus = 'CONGESTED';
            }
            continue;
          }

          // Ground roads, bridges, mountain passes
          hitHazards.push(h.id);
          h.affectedEdgeIds.push(edge.id);
          const overlapFactor = 1 - Math.min(1, dist / Math.max(1, h.radius));
          const effectiveSev = Math.min(1, h.severity * (0.75 + 0.35 * overlapFactor));
          maxSeverity = Math.max(maxSeverity, effectiveSev);

          if (h.type === 'LANDSLIDE' || h.type === 'BRIDGE_FAILURE') {
            if (effectiveSev >= 0.52) {
              worstStatus = 'BLOCKED';
            } else if (worstStatus === 'OPEN') {
              worstStatus = 'CONGESTED';
            }
          } else if (h.type === 'FLOOD') {
            if (edge.terrain === 'bridge' && effectiveSev >= 0.55) {
              worstStatus = 'FLOODED';
            } else if (effectiveSev >= 0.62) {
              if (worstStatus !== 'BLOCKED') worstStatus = 'FLOODED';
            } else if (worstStatus === 'OPEN') {
              worstStatus = 'CONGESTED';
            }
          } else if (h.type === 'STORM_CELL') {
            if (effectiveSev >= 0.85 && edge.terrain === 'bridge') {
              if (worstStatus !== 'BLOCKED') worstStatus = 'FLOODED';
            } else if (worstStatus === 'OPEN') {
              worstStatus = 'CONGESTED';
            }
          }
        }
      }
    }

    const baseRisk = edge.terrain === 'bridge' ? 14 : edge.terrain === 'mountain_pass' ? 10 : 5;
    edge.hazardIds = hitHazards;
    edge.status = worstStatus;
    edge.riskScore = Math.min(100, Math.round(baseRisk + maxSeverity * 88));

    const wasPassable = prevStatus === 'OPEN' || prevStatus === 'CONGESTED';
    const isNowImpassable = edge.status === 'BLOCKED' || edge.status === 'FLOODED';
    if (wasPassable && isNowImpassable) {
      newlyBlockedEdgeIds.push(edge.id);
    } else if (!wasPassable && !isNowImpassable) {
      clearedEdgeIds.push(edge.id);
    }
  }

  return { newlyBlockedEdgeIds, clearedEdgeIds };
}

export function isEdgeTraversable(edge: MapEdge, capability: VehicleCapability): boolean {
  if (capability === 'air') {
    return edge.terrain === 'air_corridor' && edge.status !== 'BLOCKED' && edge.status !== 'FLOODED';
  }
  if (edge.terrain === 'air_corridor') {
    return false;
  }
  if (edge.status === 'BLOCKED') {
    return false;
  }
  if (edge.status === 'FLOODED') {
    return capability === 'amphibious';
  }
  return true;
}

export function computeEdgeTravelCost(
  edge: MapEdge,
  capability: VehicleCapability,
  vehicleSpeedKmh: number,
): { minutes: number; weight: number } {
  let effectiveSpeed = Math.min(vehicleSpeedKmh, edge.baseSpeedKmh);
  if (capability === 'air') {
    effectiveSpeed = vehicleSpeedKmh;
  }
  if (edge.status === 'CONGESTED') {
    effectiveSpeed *= 0.65;
  } else if (edge.status === 'FLOODED' && capability === 'amphibious') {
    effectiveSpeed *= 0.55;
  }
  const minutes = (edge.distanceKm / Math.max(10, effectiveSpeed)) * 60;
  // Risk-aware cost: penalize high-risk corridors so safe detours are preferred
  const riskMultiplier = 1 + (edge.riskScore / 100) * (capability === 'road' ? 1.4 : 0.6);
  return {
    minutes,
    weight: minutes * riskMultiplier,
  };
}

/**
 * A* pathfinding that finds the safest, fastest feasible route around hazards
 * according to the vehicle's terrain capability.
 */
export function findSafeRoute(
  startNodeId: string,
  goalNodeId: string,
  nodes: MapNode[],
  edges: MapEdge[],
  capability: VehicleCapability,
  vehicleSpeedKmh = 70,
): RouteResult {
  if (startNodeId === goalNodeId) {
    return {
      reachable: true,
      pathNodeIds: [startNodeId],
      pathEdgeIds: [],
      totalDistanceKm: 0,
      estimatedMinutes: 0,
      avgRiskScore: 0,
      maxRiskScore: 0,
      avoidedHazardIds: [],
    };
  }

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const goalNode = nodeMap.get(goalNodeId);
  if (!nodeMap.has(startNodeId) || !goalNode) {
    return {
      reachable: false,
      pathNodeIds: [],
      pathEdgeIds: [],
      totalDistanceKm: 0,
      estimatedMinutes: Infinity,
      avgRiskScore: 100,
      maxRiskScore: 100,
      avoidedHazardIds: [],
    };
  }

  // Build adjacency list
  const adj = new Map<string, Array<{ to: string; edge: MapEdge }>>();
  for (const edge of edges) {
    if (!isEdgeTraversable(edge, capability)) continue;
    if (!adj.has(edge.from)) adj.set(edge.from, []);
    if (!adj.has(edge.to)) adj.set(edge.to, []);
    adj.get(edge.from)!.push({ to: edge.to, edge });
    adj.get(edge.to)!.push({ to: edge.from, edge });
  }

  const heuristic = (nodeId: string): number => {
    const n = nodeMap.get(nodeId);
    if (!n) return 0;
    // Roughly 10 map units ~= 1 km
    const approxKm = Math.hypot(n.x - goalNode.x, n.y - goalNode.y) / 10;
    return (approxKm / Math.max(30, vehicleSpeedKmh)) * 60;
  };

  const openSet = new Set<string>([startNodeId]);
  const cameFromNode = new Map<string, string>();
  const cameFromEdge = new Map<string, MapEdge>();
  const gScore = new Map<string, number>([[startNodeId, 0]]);
  const fScore = new Map<string, number>([[startNodeId, heuristic(startNodeId)]]);

  while (openSet.size > 0) {
    let current = '';
    let bestF = Infinity;
    for (const id of openSet) {
      const f = fScore.get(id) ?? Infinity;
      if (f < bestF) {
        bestF = f;
        current = id;
      }
    }

    if (current === goalNodeId) {
      const pathNodeIds: string[] = [current];
      const pathEdgeIds: string[] = [];
      let totalDistanceKm = 0;
      let estimatedMinutes = 0;
      let riskSum = 0;
      let maxRiskScore = 0;

      let cursor = current;
      while (cameFromNode.has(cursor)) {
        const edge = cameFromEdge.get(cursor)!;
        const prev = cameFromNode.get(cursor)!;
        pathEdgeIds.unshift(edge.id);
        pathNodeIds.unshift(prev);
        totalDistanceKm += edge.distanceKm;
        estimatedMinutes += computeEdgeTravelCost(edge, capability, vehicleSpeedKmh).minutes;
        riskSum += edge.riskScore;
        maxRiskScore = Math.max(maxRiskScore, edge.riskScore);
        cursor = prev;
      }

      const avoidedHazardIds = Array.from(
        new Set(
          edges
            .filter((e) => (e.status === 'BLOCKED' || e.status === 'FLOODED') && e.hazardIds.length > 0)
            .flatMap((e) => e.hazardIds),
        ),
      );

      return {
        reachable: true,
        pathNodeIds,
        pathEdgeIds,
        totalDistanceKm: Math.round(totalDistanceKm * 10) / 10,
        estimatedMinutes: Math.round(estimatedMinutes * 10) / 10,
        avgRiskScore: pathEdgeIds.length > 0 ? Math.round(riskSum / pathEdgeIds.length) : 0,
        maxRiskScore,
        avoidedHazardIds,
      };
    }

    openSet.delete(current);
    const neighbors = adj.get(current) ?? [];
    for (const { to, edge } of neighbors) {
      const cost = computeEdgeTravelCost(edge, capability, vehicleSpeedKmh).weight;
      const tentativeG = (gScore.get(current) ?? Infinity) + cost;
      if (tentativeG < (gScore.get(to) ?? Infinity)) {
        cameFromNode.set(to, current);
        cameFromEdge.set(to, edge);
        gScore.set(to, tentativeG);
        fScore.set(to, tentativeG + heuristic(to));
        openSet.add(to);
      }
    }
  }

  return {
    reachable: false,
    pathNodeIds: [],
    pathEdgeIds: [],
    totalDistanceKm: 0,
    estimatedMinutes: Infinity,
    avgRiskScore: 100,
    maxRiskScore: 100,
    avoidedHazardIds: [],
  };
}
