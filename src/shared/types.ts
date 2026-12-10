export type SupplyCategory = 'medical' | 'water' | 'rations' | 'power' | 'shelter';

export const SUPPLY_CATEGORIES: readonly SupplyCategory[] = [
  'medical',
  'water',
  'rations',
  'power',
  'shelter',
] as const;

export type InventoryMap = Record<SupplyCategory, number>;

export type TerrainType = 'highway' | 'arterial' | 'bridge' | 'mountain_pass' | 'air_corridor';

export type EdgeStatus = 'OPEN' | 'CONGESTED' | 'FLOODED' | 'BLOCKED';

export type VehicleCapability = 'road' | 'amphibious' | 'air';

export type VehicleStatus =
  | 'IDLE'
  | 'DISPATCHING'
  | 'EN_ROUTE_TO_SUPPLIER'
  | 'LOADING'
  | 'EN_ROUTE_TO_DEMAND'
  | 'REROUTING'
  | 'DELIVERED';

export type PriorityLevel = 'CRITICAL' | 'HIGH' | 'MODERATE';

export const PRIORITY_LEVELS: readonly PriorityLevel[] = ['CRITICAL', 'HIGH', 'MODERATE'] as const;

export type HazardType = 'FLOOD' | 'STORM_CELL' | 'LANDSLIDE' | 'BRIDGE_FAILURE';

export const HAZARD_TYPES: readonly HazardType[] = [
  'FLOOD',
  'STORM_CELL',
  'LANDSLIDE',
  'BRIDGE_FAILURE',
] as const;

export type AgentId =
  | 'WeatherSentinel'
  | 'DemandTriage'
  | 'SupplyOptimizer'
  | 'RouteDispatcher'
  | 'SwarmOrchestrator';

export type AgentState = 'MONITORING' | 'ANALYZING' | 'NEGOTIATING' | 'ROUTING' | 'EXECUTING' | 'ALERTING';

export type ScenarioPresetId =
  | 'baseline_flood'
  | 'flash_flood_surge'
  | 'coastal_typhoon'
  | 'mountain_landslide'
  | 'multi_disaster_cascade';

export interface MapNode {
  id: string;
  name: string;
  x: number;
  y: number;
  elevationM: number;
  kind: 'junction' | 'supplier' | 'demand' | 'airstrip';
  refId?: string;
}

export interface MapEdge {
  id: string;
  name: string;
  from: string;
  to: string;
  distanceKm: number;
  baseSpeedKmh: number;
  terrain: TerrainType;
  status: EdgeStatus;
  manualBlocked?: boolean;
  riskScore: number; // 0..100
  hazardIds: string[];
}

export interface WeatherHazard {
  id: string;
  name: string;
  type: HazardType;
  x: number;
  y: number;
  radius: number;
  severity: number; // 0.1..1.0
  windKnots: number;
  rainfallMmHr: number;
  vx: number; // units per tick
  vy: number;
  expansionRate: number; // radius delta per tick
  maxRadius: number;
  active: boolean;
  affectedEdgeIds: string[];
  createdAtTick: number;
}

export interface SupplierHub {
  id: string;
  name: string;
  nodeId: string;
  region: string;
  inventory: InventoryMap;
  reserved: InventoryMap;
  capacity: InventoryMap;
  dispatchDelayMin: number;
  floodRisk: number; // 0..100
  operational: boolean;
}

export interface DemandZone {
  id: string;
  name: string;
  nodeId: string;
  facilityType: 'hospital' | 'camp' | 'shelter' | 'clinic';
  population: number;
  priority: PriorityLevel;
  stock: InventoryMap;
  targetStock: InventoryMap;
  burnRatePerTick: InventoryMap;
  unmetCriticalTicks: number;
  isolated: boolean;
}

export interface Vehicle {
  id: string;
  callsign: string;
  typeLabel: string;
  capability: VehicleCapability;
  homeNodeId: string;
  currentNodeId: string;
  x: number;
  y: number;
  headingDeg: number;
  speedKmh: number;
  capacity: number;
  fuelPct: number;
  status: VehicleStatus;
  activeOrderId: string | null;
  cargo: Partial<InventoryMap>;
  cargoUnits: number;
  routeNodeIds: string[];
  routeEdgeIds: string[];
  routeProgressIdx: number; // index along routeNodeIds (current segment start)
  segmentProgress: number; // 0..1 along current segment
  etaMinutes: number;
  totalDistanceKm: number;
  rerouteCount: number;
  deliveriesCompleted: number;
}

export type OrderStatus =
  | 'DETECTED'
  | 'SOURCING'
  | 'NEGOTIATING'
  | 'DISPATCHED'
  | 'IN_TRANSIT'
  | 'REROUTED'
  | 'DELIVERED'
  | 'QUEUED';

export interface ReliefOrder {
  id: string;
  demandZoneId: string;
  demandZoneName: string;
  category: SupplyCategory;
  quantity: number;
  priority: PriorityLevel;
  urgencyScore: number;
  status: OrderStatus;
  supplierId: string | null;
  supplierName: string | null;
  vehicleId: string | null;
  vehicleCallsign: string | null;
  createdAtTick: number;
  dispatchedAtTick: number | null;
  deliveredAtTick: number | null;
  estimatedMinutes: number | null;
  reroutes: number;
  notes: string;
}

export interface AgentProfile {
  id: AgentId;
  name: string;
  role: string;
  state: AgentState;
  lastAction: string;
  lastTick: number;
  decisionsCount: number;
}

export type MessageKind =
  | 'HAZARD_ALERT'
  | 'DEMAND_TRIAGE'
  | 'SUPPLY_PROPOSAL'
  | 'ROUTE_PLAN'
  | 'NEGOTIATION'
  | 'DISPATCH'
  | 'AUTONOMOUS_REROUTE'
  | 'DELIVERY_COMPLETE'
  | 'OPERATOR_CMD';

export interface SwarmMessage {
  id: string;
  tick: number;
  timestamp: string;
  from: AgentId | 'Operator';
  to: AgentId | 'Swarm';
  kind: MessageKind;
  severity: 'info' | 'warn' | 'critical' | 'success';
  summary: string;
  details?: string;
}

export interface SimulationMetrics {
  ordersTotal: number;
  ordersDelivered: number;
  ordersActive: number;
  ordersQueued: number;
  fulfillmentRatePct: number;
  totalUnitsDelivered: number;
  autonomousReroutes: number;
  avgResponseMinutes: number;
  fleetUtilizationPct: number;
  blockedCorridors: number;
  criticalZonesCount: number;
  networkHealthPct: number;
  throughputHistory: Array<{ tick: number; delivered: number; active: number; risk: number }>;
}

export interface SimulationState {
  tick: number;
  simTimeIso: string;
  running: boolean;
  speedMultiplier: 1 | 2 | 4;
  scenarioId: ScenarioPresetId;
  threatLevel: 'LOW' | 'ELEVATED' | 'SEVERE' | 'CRITICAL';
  nodes: MapNode[];
  edges: MapEdge[];
  hazards: WeatherHazard[];
  suppliers: SupplierHub[];
  demandZones: DemandZone[];
  vehicles: Vehicle[];
  orders: ReliefOrder[];
  agents: AgentProfile[];
  messages: SwarmMessage[];
  metrics: SimulationMetrics;
}

export const SUPPLY_META: Record<
  SupplyCategory,
  { label: string; short: string; unit: string; color: string }
> = {
  medical: { label: 'Medical Kits', short: 'MED', unit: 'kits', color: '#f43f5e' },
  water: { label: 'Potable Water', short: 'H2O', unit: 'pallets', color: '#38bdf8' },
  rations: { label: 'Food Rations', short: 'FOOD', unit: 'crates', color: '#f59e0b' },
  power: { label: 'Power & Fuel', short: 'PWR', unit: 'units', color: '#a855f7' },
  shelter: { label: 'Shelter Tarps', short: 'SHLT', unit: 'kits', color: '#10b981' },
};
