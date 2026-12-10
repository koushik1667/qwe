import {
  INITIAL_EDGES,
  INITIAL_NODES,
  MAP_HEIGHT,
  MAP_WIDTH,
  SCENARIOS,
  createInitialDemandZones,
  createInitialSuppliers,
  createInitialVehicles,
} from '../shared/mapData.js';
import type {
  AgentId,
  AgentProfile,
  DemandZone,
  HazardType,
  MapEdge,
  MapNode,
  MessageKind,
  PriorityLevel,
  ReliefOrder,
  ScenarioPresetId,
  SimulationState,
  SupplierHub,
  SupplyCategory,
  SwarmMessage,
  Vehicle,
  WeatherHazard,
} from '../shared/types.js';
import { SUPPLY_CATEGORIES, SUPPLY_META } from '../shared/types.js';
import {
  computeReachableNodeIds,
  evaluateNetworkHazards,
  findSafeRoute,
} from './routing.js';
import { parseOperatorCommand } from './commandParser.js';
import {
  SIM_MINUTES_PER_TICK,
  createInitialAgentProfiles,
  recomputeSimulationMetrics,
} from './simulationMetrics.js';
import {
  advanceFleetStep,
  loadCargoFromSupplier,
  rerouteThreatenedFleet,
  type FleetCallbacks,
} from './vehicleMovement.js';

const MAX_MESSAGES = 90;
const MAX_ORDERS = 60;

interface CandidatePlan {
  supplier: SupplierHub;
  vehicle: Vehicle;
  leg1Nodes: string[];
  leg1Edges: string[];
  leg2Nodes: string[];
  leg2Edges: string[];
  totalMin: number;
  totalDist: number;
  assignQty: number;
  score: number;
  escalatedCapability: boolean;
}

/**
 * Multi-agent autonomous emergency supply-chain and disaster logistics simulation engine.
 */
export class SwarmEngine {
  private state: SimulationState;
  private seq = 1;
  private readonly fleetCallbacks: FleetCallbacks = {
    touchAgent: (id, agentState, action) => this.touchAgent(id, agentState, action),
    logMessage: (from, to, kind, severity, summary) =>
      this.logMessage(from, to, kind, severity, summary),
  };

  constructor(initialScenario: ScenarioPresetId = 'baseline_flood') {
    this.state = this.buildInitialState(initialScenario);
    this.runInitialSweep();
  }

  private nextId(prefix: string): string {
    this.seq += 1;
    return `${prefix}-${this.seq}`;
  }

  private formatSimIso(tick: number): string {
    const base = new Date('2026-12-10T08:00:00Z').getTime();
    return new Date(base + tick * SIM_MINUTES_PER_TICK * 60_000).toISOString();
  }

  private buildInitialState(scenarioId: ScenarioPresetId): SimulationState {
    const scenario = SCENARIOS[scenarioId] ?? SCENARIOS.baseline_flood;
    const nodes: MapNode[] = INITIAL_NODES.map((n) => ({ ...n }));
    const edges: MapEdge[] = INITIAL_EDGES.map((e) => ({ ...e, hazardIds: [] }));
    const hazards: WeatherHazard[] = scenario.hazards.map((h) => ({
      ...h,
      affectedEdgeIds: [],
      createdAtTick: 0,
    }));

    evaluateNetworkHazards(nodes, edges, hazards);

    return {
      tick: 0,
      simTimeIso: this.formatSimIso(0),
      running: true,
      speedMultiplier: 1,
      scenarioId,
      threatLevel: 'ELEVATED',
      nodes,
      edges,
      hazards,
      suppliers: createInitialSuppliers(),
      demandZones: createInitialDemandZones(),
      vehicles: createInitialVehicles(),
      orders: [],
      agents: createInitialAgentProfiles(hazards.length, scenario.name),
      messages: [],
      metrics: {
        ordersTotal: 0,
        ordersDelivered: 0,
        ordersActive: 0,
        ordersQueued: 0,
        fulfillmentRatePct: 100,
        totalUnitsDelivered: 0,
        autonomousReroutes: 0,
        avgResponseMinutes: 0,
        fleetUtilizationPct: 0,
        blockedCorridors: 0,
        criticalZonesCount: 0,
        networkHealthPct: 100,
        throughputHistory: [],
      },
    };
  }

  private runInitialSweep(): void {
    this.logMessage(
      'SwarmOrchestrator',
      'Swarm',
      'NEGOTIATION',
      'info',
      `Swarm network online under "${SCENARIOS[this.state.scenarioId].name}". Beginning autonomous coordination.`,
    );
    this.runAgentCycle(false);
    recomputeSimulationMetrics(this.state);
  }

  public getState(): SimulationState {
    return this.state;
  }

  public setRunning(running: boolean): SimulationState {
    this.state.running = running;
    return this.state;
  }

  public setSpeed(speed: 1 | 2 | 4): SimulationState {
    this.state.speedMultiplier = speed;
    return this.state;
  }

  public loadScenario(scenarioId: ScenarioPresetId): SimulationState {
    const wasRunning = this.state.running;
    const speed = this.state.speedMultiplier;
    this.seq = 1;
    this.state = this.buildInitialState(scenarioId);
    this.state.running = wasRunning;
    this.state.speedMultiplier = speed;
    this.runInitialSweep();
    return this.state;
  }

  public addHazard(input: {
    name?: string;
    type: HazardType;
    x: number;
    y: number;
    radius?: number;
    severity?: number;
    windKnots?: number;
  }): WeatherHazard {
    const typeDefaults: Record<
      HazardType,
      { r: number; sev: number; wind: number; rain: number; exp: number }
    > = {
      FLOOD: { r: 68, sev: 0.84, wind: 22, rain: 95, exp: 0.22 },
      STORM_CELL: { r: 78, sev: 0.85, wind: 50, rain: 88, exp: 0.14 },
      LANDSLIDE: { r: 54, sev: 0.94, wind: 12, rain: 40, exp: 0.04 },
      BRIDGE_FAILURE: { r: 48, sev: 0.96, wind: 15, rain: 30, exp: 0.02 },
    };
    const def = typeDefaults[input.type];
    const hazard: WeatherHazard = {
      id: this.nextId('HAZ'),
      name: input.name || `${input.type.replace('_', ' ')} Sector`,
      type: input.type,
      x: Math.max(40, Math.min(MAP_WIDTH - 40, input.x)),
      y: Math.max(40, Math.min(MAP_HEIGHT - 40, input.y)),
      radius: input.radius ?? def.r,
      severity: input.severity ?? def.sev,
      windKnots: input.windKnots ?? def.wind,
      rainfallMmHr: def.rain,
      vx: input.type === 'STORM_CELL' ? -0.45 : input.type === 'FLOOD' ? 0.15 : 0,
      vy: input.type === 'STORM_CELL' ? 0.25 : input.type === 'FLOOD' ? 0.1 : 0,
      expansionRate: def.exp,
      maxRadius: (input.radius ?? def.r) + 35,
      active: true,
      affectedEdgeIds: [],
      createdAtTick: this.state.tick,
    };

    this.state.hazards.push(hazard);
    const { newlyBlockedEdgeIds } = evaluateNetworkHazards(
      this.state.nodes,
      this.state.edges,
      this.state.hazards,
    );
    this.touchAgent(
      'WeatherSentinel',
      'ALERTING',
      `Detected ${hazard.name} affecting ${hazard.affectedEdgeIds.length} corridors`,
    );
    this.logMessage(
      'WeatherSentinel',
      'RouteDispatcher',
      'HAZARD_ALERT',
      'critical',
      `New ${hazard.type} "${hazard.name}" detected (${hazard.affectedEdgeIds.length} corridors impacted, ${newlyBlockedEdgeIds.length} newly closed).`,
    );

    rerouteThreatenedFleet(this.state, this.fleetCallbacks);
    recomputeSimulationMetrics(this.state);
    return hazard;
  }

  public removeHazard(hazardId: string): boolean {
    const idx = this.state.hazards.findIndex((h) => h.id === hazardId);
    if (idx === -1) return false;
    const [removed] = this.state.hazards.splice(idx, 1);
    evaluateNetworkHazards(this.state.nodes, this.state.edges, this.state.hazards);
    this.logMessage(
      'WeatherSentinel',
      'Swarm',
      'HAZARD_ALERT',
      'info',
      `Hazard "${removed.name}" cleared. Corridor network re-evaluated.`,
    );
    recomputeSimulationMetrics(this.state);
    return true;
  }

  public toggleEdgeBlock(edgeId: string): MapEdge | null {
    const edge = this.state.edges.find((e) => e.id === edgeId);
    if (!edge) return null;
    edge.manualBlocked = !edge.manualBlocked;
    evaluateNetworkHazards(this.state.nodes, this.state.edges, this.state.hazards);
    this.logMessage(
      'WeatherSentinel',
      'RouteDispatcher',
      'HAZARD_ALERT',
      edge.manualBlocked ? 'warn' : 'info',
      `Corridor ${edge.name} (${edge.id}) manually ${edge.manualBlocked ? 'CLOSED' : 'REOPENED'}.`,
    );
    if (edge.manualBlocked) {
      rerouteThreatenedFleet(this.state, this.fleetCallbacks);
    }
    recomputeSimulationMetrics(this.state);
    return edge;
  }

  public injectOrder(input: {
    demandZoneId: string;
    category: SupplyCategory;
    quantity?: number;
    priority?: PriorityLevel;
    notes?: string;
  }): ReliefOrder | null {
    const zone = this.state.demandZones.find((z) => z.id === input.demandZoneId);
    if (!zone) return null;

    const deficit = Math.max(
      15,
      Math.round(zone.targetStock[input.category] - zone.stock[input.category]),
    );
    const quantity = Math.max(10, Math.min(110, input.quantity ?? deficit));
    const priority: PriorityLevel = input.priority ?? 'CRITICAL';
    const priorityWeight = priority === 'CRITICAL' ? 100 : priority === 'HIGH' ? 65 : 35;

    const order: ReliefOrder = {
      id: this.nextId('ORD'),
      demandZoneId: zone.id,
      demandZoneName: zone.name,
      category: input.category,
      quantity,
      priority,
      urgencyScore:
        priorityWeight + Math.round((deficit / Math.max(1, zone.targetStock[input.category])) * 40),
      status: 'DETECTED',
      supplierId: null,
      supplierName: null,
      vehicleId: null,
      vehicleCallsign: null,
      createdAtTick: this.state.tick,
      dispatchedAtTick: null,
      deliveredAtTick: null,
      estimatedMinutes: null,
      reroutes: 0,
      notes: input.notes ?? 'Priority emergency relief request',
    };

    this.state.orders.unshift(order);
    this.trimOrders();

    this.touchAgent(
      'DemandTriage',
      'ANALYZING',
      `Triaged ${priority} ${SUPPLY_META[input.category].label} order for ${zone.name}`,
    );
    this.logMessage(
      'DemandTriage',
      'SupplyOptimizer',
      'DEMAND_TRIAGE',
      priority === 'CRITICAL' ? 'critical' : 'warn',
      `SOS Request ${order.id}: ${quantity} ${SUPPLY_META[input.category].unit} of ${SUPPLY_META[input.category].label} needed at ${zone.name} [${priority}].`,
    );

    this.runSupplyAndDispatchPass();
    recomputeSimulationMetrics(this.state);
    return order;
  }

  public step(): SimulationState {
    this.state.tick += 1;
    this.state.simTimeIso = this.formatSimIso(this.state.tick);
    this.runAgentCycle(true);
    recomputeSimulationMetrics(this.state);
    return this.state;
  }

  private runAgentCycle(advancePhysics: boolean): void {
    if (advancePhysics) {
      this.evolveWeatherAndDepletion();
    } else {
      evaluateNetworkHazards(this.state.nodes, this.state.edges, this.state.hazards);
    }

    rerouteThreatenedFleet(this.state, this.fleetCallbacks);

    if (advancePhysics) {
      advanceFleetStep(this.state, this.fleetCallbacks);
    }

    this.scanDemandTriage();
    this.runSupplyAndDispatchPass();

    if (advancePhysics && this.state.tick % 10 === 0) {
      this.replenishSuppliers();
    }
  }

  private evolveWeatherAndDepletion(): void {
    for (const h of this.state.hazards) {
      if (!h.active) continue;
      h.x += h.vx;
      h.y += h.vy;
      if (h.x < 70 || h.x > MAP_WIDTH - 70) h.vx *= -1;
      if (h.y < 60 || h.y > MAP_HEIGHT - 60) h.vy *= -1;
      h.x = Math.max(60, Math.min(MAP_WIDTH - 60, h.x));
      h.y = Math.max(55, Math.min(MAP_HEIGHT - 55, h.y));
      if (h.radius < h.maxRadius) {
        h.radius = Math.min(h.maxRadius, h.radius + h.expansionRate);
      }
    }

    const { newlyBlockedEdgeIds, clearedEdgeIds } = evaluateNetworkHazards(
      this.state.nodes,
      this.state.edges,
      this.state.hazards,
    );

    if (newlyBlockedEdgeIds.length > 0) {
      const edgeMap = new Map(this.state.edges.map((e) => [e.id, e]));
      const names = newlyBlockedEdgeIds
        .map((id) => edgeMap.get(id)?.name ?? id)
        .slice(0, 3)
        .join(', ');
      this.touchAgent('WeatherSentinel', 'ALERTING', `Corridor closure: ${names}`);
      this.logMessage(
        'WeatherSentinel',
        'RouteDispatcher',
        'HAZARD_ALERT',
        'warn',
        `Weather shift closed ${newlyBlockedEdgeIds.length} corridor(s): ${names}.`,
      );
    } else if (clearedEdgeIds.length > 0) {
      this.touchAgent('WeatherSentinel', 'MONITORING', `${clearedEdgeIds.length} corridor(s) reopened`);
    } else {
      this.touchAgent(
        'WeatherSentinel',
        'MONITORING',
        `Monitoring ${this.state.hazards.length} active weather hazards`,
      );
    }

    const nodeMap = new Map(this.state.nodes.map((n) => [n.id, n]));
    for (const sup of this.state.suppliers) {
      const node = nodeMap.get(sup.nodeId);
      if (!node) continue;
      let maxRisk = 4;
      for (const h of this.state.hazards) {
        if (!h.active) continue;
        const d = Math.hypot(node.x - h.x, node.y - h.y);
        if (d < h.radius * 1.45) {
          const proximity = 1 - d / (h.radius * 1.45);
          maxRisk = Math.max(maxRisk, Math.round(h.severity * proximity * 100));
        }
      }
      sup.floodRisk = maxRisk;
    }

    const operationalSupplierNodes = this.state.suppliers
      .filter((s) => s.operational)
      .map((s) => s.nodeId);
    const reachableNodeIds = computeReachableNodeIds(operationalSupplierNodes, this.state.edges);

    for (const zone of this.state.demandZones) {
      let minRatio = 1;
      for (const cat of SUPPLY_CATEGORIES) {
        zone.stock[cat] = Math.max(
          0,
          Math.round((zone.stock[cat] - zone.burnRatePerTick[cat]) * 10) / 10,
        );
        minRatio = Math.min(minRatio, zone.stock[cat] / Math.max(1, zone.targetStock[cat]));
      }
      if (minRatio < 0.25) {
        zone.priority = 'CRITICAL';
        zone.unmetCriticalTicks += 1;
      } else if (minRatio < 0.5) {
        zone.priority = 'HIGH';
      } else {
        zone.priority = 'MODERATE';
      }
      zone.isolated = !reachableNodeIds.has(zone.nodeId);
    }
  }

  private scanDemandTriage(): void {
    let createdCount = 0;

    // Precompute incoming open quantities & total open orders in a single O(N) pass
    const incomingByZoneCat = new Map<string, number>();
    let activeOpen = 0;
    for (const o of this.state.orders) {
      if (o.status === 'DELIVERED') continue;
      activeOpen += 1;
      const key = `${o.demandZoneId}:${o.category}`;
      incomingByZoneCat.set(key, (incomingByZoneCat.get(key) ?? 0) + o.quantity);
    }

    const orderedZones = [...this.state.demandZones].sort((a, b) => {
      const minA = Math.min(...SUPPLY_CATEGORIES.map((c) => a.stock[c] / a.targetStock[c]));
      const minB = Math.min(...SUPPLY_CATEGORIES.map((c) => b.stock[c] / b.targetStock[c]));
      return minA - minB;
    });

    for (const zone of orderedZones) {
      if (activeOpen >= 12) break;
      for (const cat of SUPPLY_CATEGORIES) {
        if (activeOpen >= 12) break;
        const incomingQty = incomingByZoneCat.get(`${zone.id}:${cat}`) ?? 0;
        const projectedRatio = (zone.stock[cat] + incomingQty) / Math.max(1, zone.targetStock[cat]);
        const threshold = zone.priority === 'CRITICAL' ? 0.62 : 0.48;

        if (projectedRatio >= threshold) continue;

        const deficit = Math.round(zone.targetStock[cat] - (zone.stock[cat] + incomingQty));
        const qty = Math.max(20, Math.min(95, deficit));
        const currentRatio = zone.stock[cat] / zone.targetStock[cat];
        const priority: PriorityLevel =
          currentRatio < 0.28 ? 'CRITICAL' : currentRatio < 0.48 ? 'HIGH' : 'MODERATE';
        const pWeight = priority === 'CRITICAL' ? 100 : priority === 'HIGH' ? 65 : 35;

        const order: ReliefOrder = {
          id: this.nextId('ORD'),
          demandZoneId: zone.id,
          demandZoneName: zone.name,
          category: cat,
          quantity: qty,
          priority,
          urgencyScore: pWeight + Math.round((1 - projectedRatio) * 50),
          status: 'DETECTED',
          supplierId: null,
          supplierName: null,
          vehicleId: null,
          vehicleCallsign: null,
          createdAtTick: this.state.tick,
          dispatchedAtTick: null,
          deliveredAtTick: null,
          estimatedMinutes: null,
          reroutes: 0,
          notes: `Autonomous depletion trigger (${Math.round(projectedRatio * 100)}% projected stock)`,
        };

        this.state.orders.unshift(order);
        activeOpen += 1;
        createdCount += 1;
        if (createdCount <= 2) {
          this.logMessage(
            'DemandTriage',
            'SupplyOptimizer',
            'DEMAND_TRIAGE',
            priority === 'CRITICAL' ? 'critical' : 'info',
            `${zone.name} low on ${SUPPLY_META[cat].label} (${Math.round(zone.stock[cat])}/${zone.targetStock[cat]}). Queued ${order.id} (${qty} ${SUPPLY_META[cat].unit}).`,
          );
        }
      }
    }

    this.trimOrders();
    this.touchAgent(
      'DemandTriage',
      createdCount > 0 ? 'EXECUTING' : 'MONITORING',
      createdCount > 0
        ? `Issued ${createdCount} new relief order(s)`
        : 'All zone depletion curves under watch',
    );
  }

  private evaluateCandidatePlans(
    order: ReliefOrder,
    demandZone: DemandZone,
    idleVehicles: Vehicle[],
  ): CandidatePlan[] {
    const candidates: CandidatePlan[] = [];
    let roadBlockedCount = 0;

    for (const sup of this.state.suppliers) {
      if (!sup.operational) continue;
      const availStock = sup.inventory[order.category] - sup.reserved[order.category];
      if (availStock < 10) continue;

      for (const veh of idleVehicles) {
        const leg1 = findSafeRoute(
          veh.currentNodeId,
          sup.nodeId,
          this.state.nodes,
          this.state.edges,
          veh.capability,
          veh.speedKmh,
        );
        if (!leg1.reachable) {
          if (veh.capability === 'road') roadBlockedCount += 1;
          continue;
        }

        const leg2 = findSafeRoute(
          sup.nodeId,
          demandZone.nodeId,
          this.state.nodes,
          this.state.edges,
          veh.capability,
          veh.speedKmh,
        );
        if (!leg2.reachable) {
          if (veh.capability === 'road') roadBlockedCount += 1;
          continue;
        }

        const assignQty = Math.min(order.quantity, Math.floor(availStock), veh.capacity);
        if (assignQty < 8) continue;

        const totalMin =
          Math.round((leg1.estimatedMinutes + leg2.estimatedMinutes + sup.dispatchDelayMin) * 10) /
          10;
        const totalDist = Math.round((leg1.totalDistanceKm + leg2.totalDistanceKm) * 10) / 10;
        const fillRatio = assignQty / order.quantity;
        const riskPenalty = (leg2.avgRiskScore + sup.floodRisk) * 0.35;
        const fuelPenalty = veh.fuelPct < 25 ? (25 - veh.fuelPct) * 0.4 : 0;
        const assetPreservePenalty =
          veh.capability === 'air' && roadBlockedCount === 0 && order.priority !== 'CRITICAL'
            ? 18
            : veh.capability === 'amphibious' && leg2.maxRiskScore < 40
              ? 8
              : 0;

        candidates.push({
          supplier: sup,
          vehicle: veh,
          leg1Nodes: leg1.pathNodeIds,
          leg1Edges: leg1.pathEdgeIds,
          leg2Nodes: leg2.pathNodeIds,
          leg2Edges: leg2.pathEdgeIds,
          totalMin,
          totalDist,
          assignQty,
          score: fillRatio * 100 - totalMin * 0.9 - riskPenalty - assetPreservePenalty - fuelPenalty,
          escalatedCapability: veh.capability !== 'road' && roadBlockedCount > 0,
        });
      }
    }

    return candidates.sort((a, b) => b.score - a.score);
  }

  private assignCandidatePlan(
    order: ReliefOrder,
    demandZone: DemandZone,
    best: CandidatePlan,
  ): void {
    best.supplier.reserved[order.category] += best.assignQty;
    const remainder = order.quantity - best.assignQty;
    if (remainder > 0) {
      order.quantity = best.assignQty;
      if (remainder >= 10) {
        const splitOrder: ReliefOrder = {
          ...order,
          id: this.nextId('ORD'),
          quantity: remainder,
          status: 'SOURCING',
          supplierId: null,
          supplierName: null,
          vehicleId: null,
          vehicleCallsign: null,
          notes: `Split remainder from ${order.id} (${best.vehicle.callsign} cap ${best.vehicle.capacity})`,
        };
        this.state.orders.push(splitOrder);
        this.logMessage(
          'SupplyOptimizer',
          'SwarmOrchestrator',
          'NEGOTIATION',
          'info',
          `Order ${order.id} split: ${best.assignQty} ${SUPPLY_META[order.category].unit} via ${best.vehicle.callsign}; ${remainder} queued in ${splitOrder.id}.`,
        );
      }
    }

    const veh = best.vehicle;
    order.supplierId = best.supplier.id;
    order.supplierName = best.supplier.name;
    order.vehicleId = veh.id;
    order.vehicleCallsign = veh.callsign;
    order.status = 'DISPATCHED';
    order.dispatchedAtTick = this.state.tick;
    order.estimatedMinutes = best.totalMin;

    veh.activeOrderId = order.id;
    veh.cargo = { [order.category]: best.assignQty };
    veh.cargoUnits = best.assignQty;
    veh.etaMinutes = best.totalMin;
    veh.totalDistanceKm = best.totalDist;
    veh.routeProgressIdx = 0;
    veh.segmentProgress = 0;

    if (veh.currentNodeId === best.supplier.nodeId) {
      loadCargoFromSupplier(veh, best.supplier, order.category, best.assignQty);
      veh.routeNodeIds = best.leg2Nodes;
      veh.routeEdgeIds = best.leg2Edges;
      veh.status = 'EN_ROUTE_TO_DEMAND';
      order.status = 'IN_TRANSIT';
    } else {
      veh.routeNodeIds = best.leg1Nodes;
      veh.routeEdgeIds = best.leg1Edges;
      veh.status = 'EN_ROUTE_TO_SUPPLIER';
    }

    this.touchAgent(
      'SupplyOptimizer',
      'EXECUTING',
      `Reserved ${best.assignQty} ${SUPPLY_META[order.category].short} at ${best.supplier.name}`,
    );
    this.touchAgent(
      'RouteDispatcher',
      'ROUTING',
      `Dispatched ${veh.callsign} -> ${demandZone.name} (${best.totalMin}m)`,
    );
    this.touchAgent('SwarmOrchestrator', 'EXECUTING', `Coordinated ${order.id} via ${veh.callsign}`);

    if (best.escalatedCapability) {
      this.logMessage(
        'SwarmOrchestrator',
        'RouteDispatcher',
        'NEGOTIATION',
        'warn',
        `Ground corridors blocked for ${demandZone.name}. Escalated to ${veh.typeLabel} (${veh.callsign}) from ${best.supplier.name}.`,
      );
    }

    this.logMessage(
      'RouteDispatcher',
      'Swarm',
      'DISPATCH',
      'success',
      `Dispatched ${veh.callsign} (${best.assignQty} ${SUPPLY_META[order.category].label}) from ${best.supplier.name} to ${demandZone.name} — ETA ${best.totalMin}m (${best.totalDist} km).`,
    );
  }

  private runSupplyAndDispatchPass(): void {
    const pendingOrders = this.state.orders
      .filter(
        (o) =>
          o.status === 'DETECTED' ||
          o.status === 'SOURCING' ||
          o.status === 'NEGOTIATING' ||
          o.status === 'QUEUED',
      )
      .sort((a, b) => b.urgencyScore - a.urgencyScore);

    if (pendingOrders.length === 0) {
      this.touchAgent('SupplyOptimizer', 'MONITORING', 'Inventory allocations balanced');
      this.touchAgent('RouteDispatcher', 'MONITORING', 'All active convoys on safe paths');
      return;
    }

    const demandMap = new Map(this.state.demandZones.map((z) => [z.id, z]));
    for (const order of pendingOrders) {
      const demandZone = demandMap.get(order.demandZoneId);
      if (!demandZone) continue;

      const idleVehicles = this.state.vehicles.filter((v) => v.status === 'IDLE');
      if (idleVehicles.length === 0) {
        order.status = 'QUEUED';
        this.touchAgent('SwarmOrchestrator', 'NEGOTIATING', `Queuing ${order.id} — full fleet engaged`);
        continue;
      }

      const candidates = this.evaluateCandidatePlans(order, demandZone, idleVehicles);
      if (candidates.length === 0) {
        order.status = 'QUEUED';
        this.touchAgent(
          'SwarmOrchestrator',
          'ALERTING',
          `No safe corridor or asset available for ${order.id} (${demandZone.name})`,
        );
        continue;
      }

      this.assignCandidatePlan(order, demandZone, candidates[0]);
    }
  }

  private replenishSuppliers(): void {
    for (const sup of this.state.suppliers) {
      if (sup.floodRisk >= 80) continue;
      for (const cat of SUPPLY_CATEGORIES) {
        const room = sup.capacity[cat] - sup.inventory[cat];
        if (room > 10) {
          sup.inventory[cat] = Math.min(sup.capacity[cat], sup.inventory[cat] + Math.round(room * 0.14));
        }
      }
    }
  }

  /**
   * Executes a natural-language operator directive against the active swarm state.
   */
  public executeOperatorCommand(
    rawCommand: string,
    operatorLabel?: string,
  ): { reply: string; state: SimulationState } {
    const cmd = rawCommand.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 500);
    const safeOp = operatorLabel?.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 64);

    this.logMessage(
      'Operator',
      'SwarmOrchestrator',
      'OPERATOR_CMD',
      'info',
      safeOp ? `[${safeOp}] ${cmd}` : cmd,
    );

    const intent = parseOperatorCommand(cmd, this.state.nodes, this.state.demandZones);

    if (intent.type === 'empty') {
      return {
        reply:
          'Enter a directive such as "sitrep", "send 60 medical to St. Jude", "flood eastport", "reroute", or "help".',
        state: this.state,
      };
    }

    if (intent.type === 'help') {
      const reply =
        'Commands: "sitrep", "send <qty> <medical|water|rations|power|shelter> to <zone>", "flood|storm|landslide <location>", "reroute", "clear hazards", "pause", "resume".';
      this.logMessage('SwarmOrchestrator', 'Swarm', 'OPERATOR_CMD', 'info', reply);
      return { reply, state: this.state };
    }

    if (intent.type === 'pause') {
      this.setRunning(false);
      const reply = 'Simulation paused. Swarm agents holding current positions.';
      this.logMessage('SwarmOrchestrator', 'Swarm', 'OPERATOR_CMD', 'info', reply);
      return { reply, state: this.state };
    }

    if (intent.type === 'resume') {
      this.setRunning(true);
      const reply = 'Simulation resumed. Autonomous swarm telemetry active.';
      this.logMessage('SwarmOrchestrator', 'Swarm', 'OPERATOR_CMD', 'info', reply);
      return { reply, state: this.state };
    }

    if (intent.type === 'clear_hazards') {
      this.state.hazards = [];
      for (const e of this.state.edges) e.manualBlocked = false;
      evaluateNetworkHazards(this.state.nodes, this.state.edges, this.state.hazards);
      recomputeSimulationMetrics(this.state);
      const reply = 'All weather hazards and manual roadblocks cleared. Full corridor network open.';
      this.logMessage('WeatherSentinel', 'Swarm', 'HAZARD_ALERT', 'success', reply);
      return { reply, state: this.state };
    }

    if (intent.type === 'reroute') {
      rerouteThreatenedFleet(this.state, this.fleetCallbacks);
      this.runSupplyAndDispatchPass();
      recomputeSimulationMetrics(this.state);
      const reply = `Swarm re-evaluated all active routes and pending orders (${this.state.metrics.ordersActive} active, ${this.state.metrics.ordersQueued} queued).`;
      this.logMessage('RouteDispatcher', 'SwarmOrchestrator', 'ROUTE_PLAN', 'info', reply);
      return { reply, state: this.state };
    }

    if (intent.type === 'inject_hazard') {
      const h = this.addHazard({
        name: `Directed ${intent.hazardType.replace('_', ' ')} (${intent.targetNode.name})`,
        type: intent.hazardType,
        x: intent.targetNode.x,
        y: intent.targetNode.y,
      });
      const reply = `Injected ${h.type} near ${intent.targetNode.name}: ${h.affectedEdgeIds.length} corridors affected; swarm rerouted active convoys.`;
      return { reply, state: this.state };
    }

    if (intent.type === 'dispatch_order') {
      const order = this.injectOrder({
        demandZoneId: intent.zone.id,
        category: intent.category,
        quantity: intent.quantity,
        priority: 'CRITICAL',
        notes: `Operator directive: "${cmd}"`,
      });
      const reply = order
        ? `Order ${order.id} (${order.quantity} ${SUPPLY_META[intent.category].label} -> ${intent.zone.name}) processed: status ${order.status}${order.vehicleCallsign ? ` via ${order.vehicleCallsign}` : ''}.`
        : 'Unable to parse target relief zone.';
      return { reply, state: this.state };
    }

    const criticalNames = this.state.demandZones
      .filter((z) => z.priority === 'CRITICAL')
      .map((z) => z.name)
      .join(', ');
    const reply = `SITREP T+${this.state.tick}: Threat=${this.state.threatLevel}, Network Health=${this.state.metrics.networkHealthPct}%, Active Convoys=${this.state.metrics.ordersActive}, Delivered=${this.state.metrics.ordersDelivered}, Reroutes=${this.state.metrics.autonomousReroutes}. Critical zones: ${criticalNames || 'None'}.`;
    this.logMessage('SwarmOrchestrator', 'Swarm', 'OPERATOR_CMD', 'info', reply);
    return { reply, state: this.state };
  }

  private touchAgent(id: AgentId, state: AgentProfile['state'], action: string): void {
    const agent = this.state.agents.find((a) => a.id === id);
    if (!agent) return;
    agent.state = state;
    agent.lastAction = action;
    agent.lastTick = this.state.tick;
    agent.decisionsCount += 1;
  }

  private logMessage(
    from: AgentId | 'Operator',
    to: AgentId | 'Swarm',
    kind: MessageKind,
    severity: SwarmMessage['severity'],
    summary: string,
  ): void {
    const msg: SwarmMessage = {
      id: this.nextId('MSG'),
      tick: this.state.tick,
      timestamp: this.state.simTimeIso,
      from,
      to,
      kind,
      severity,
      summary,
    };
    this.state.messages.unshift(msg);
    if (this.state.messages.length > MAX_MESSAGES) {
      this.state.messages.length = MAX_MESSAGES;
    }
  }

  private trimOrders(): void {
    if (this.state.orders.length <= MAX_ORDERS) return;
    const delivered = this.state.orders.filter((o) => o.status === 'DELIVERED');
    const open = this.state.orders.filter((o) => o.status !== 'DELIVERED');
    this.state.orders = [...open, ...delivered.slice(0, Math.max(10, MAX_ORDERS - open.length))];
  }
}
