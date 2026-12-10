import type {
  DemandZone,
  HazardType,
  MapNode,
  SupplyCategory,
} from '../shared/types.js';

const ZONE_KEYWORDS: ReadonlyArray<[readonly string[], string]> = [
  [['jude', 'hospital', 'trauma'], 'DEM-HOSP'],
  [['river', 'camp', 'evac'], 'DEM-RIVER'],
  [['oak', 'valley'], 'DEM-VALLEY'],
  [['eastport', 'port', 'civic'], 'DEM-PORT'],
  [['pine', 'ridge'], 'DEM-RIDGE'],
  [['southgate', 'clinic', 'south'], 'DEM-SOUTH'],
];

const CATEGORY_KEYWORDS: ReadonlyArray<[readonly string[], SupplyCategory]> = [
  [['med', 'trauma', 'kit'], 'medical'],
  [['water', 'h2o'], 'water'],
  [['food', 'ration', 'meal'], 'rations'],
  [['power', 'gen', 'fuel'], 'power'],
  [['shelter', 'tarp', 'blanket'], 'shelter'],
];

export type ParsedOperatorIntent =
  | { type: 'empty' }
  | { type: 'help' }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'clear_hazards' }
  | { type: 'reroute' }
  | { type: 'inject_hazard'; hazardType: HazardType; targetNode: MapNode }
  | { type: 'dispatch_order'; zone: DemandZone; category: SupplyCategory; quantity: number }
  | { type: 'sitrep' };

export function findMatchingDemandZone(
  text: string,
  demandZones: DemandZone[],
): DemandZone | undefined {
  for (const [keys, id] of ZONE_KEYWORDS) {
    if (keys.some((k) => text.includes(k))) {
      return demandZones.find((z) => z.id === id);
    }
  }
  return undefined;
}

export function findMatchingNode(
  text: string,
  nodes: MapNode[],
  demandZones: DemandZone[],
): MapNode | undefined {
  const zone = findMatchingDemandZone(text, demandZones);
  if (zone) return nodes.find((n) => n.id === zone.nodeId);
  return nodes.find(
    (n) =>
      text.includes(n.name.toLowerCase()) ||
      n.name
        .toLowerCase()
        .split(' ')
        .some((w) => w.length > 3 && text.includes(w)),
  );
}

export function findMatchingCategory(text: string): SupplyCategory | undefined {
  for (const [keys, cat] of CATEGORY_KEYWORDS) {
    if (keys.some((k) => text.includes(k))) return cat;
  }
  return undefined;
}

/**
 * Parses a natural-language operator directive into a structured swarm intent.
 */
export function parseOperatorCommand(
  rawCommand: string,
  nodes: MapNode[],
  demandZones: DemandZone[],
): ParsedOperatorIntent {
  const cmd = rawCommand.trim();
  if (!cmd) return { type: 'empty' };

  const lower = cmd.toLowerCase();

  if (lower === 'help' || lower === '?' || lower.includes('commands')) {
    return { type: 'help' };
  }
  if (lower.includes('pause') || lower === 'stop') {
    return { type: 'pause' };
  }
  if (lower.includes('resume') || lower === 'play' || lower === 'start') {
    return { type: 'resume' };
  }
  if (
    lower.includes('clear hazard') ||
    lower.includes('reset weather') ||
    lower.includes('reopen all') ||
    lower.includes('unblock all')
  ) {
    return { type: 'clear_hazards' };
  }
  if (lower.includes('reroute') || lower.includes('rebalance')) {
    return { type: 'reroute' };
  }

  if (
    lower.includes('flood') ||
    lower.includes('storm') ||
    lower.includes('landslide') ||
    lower.includes('washout')
  ) {
    const hazardType: HazardType = lower.includes('storm')
      ? 'STORM_CELL'
      : lower.includes('landslide')
        ? 'LANDSLIDE'
        : lower.includes('washout')
          ? 'BRIDGE_FAILURE'
          : 'FLOOD';
    const targetNode =
      findMatchingNode(lower, nodes, demandZones) ?? nodes[Math.floor(nodes.length / 2)];
    return { type: 'inject_hazard', hazardType, targetNode };
  }

  if (
    lower.includes('send') ||
    lower.includes('dispatch') ||
    lower.includes('deliver') ||
    lower.includes('need') ||
    lower.includes('sos')
  ) {
    const zone = findMatchingDemandZone(lower, demandZones) ?? demandZones[0];
    const category = findMatchingCategory(lower) ?? 'medical';
    const qtyMatch = lower.match(/\b(\d{2,3})\b/);
    const quantity = qtyMatch ? Number(qtyMatch[1]) : 60;
    return { type: 'dispatch_order', zone, category, quantity };
  }

  return { type: 'sitrep' };
}
