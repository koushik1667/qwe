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
  SimulationMetrics,
  SimulationState,
  SupplierHub,
  SupplyCategory,
  SwarmMessage,
  Vehicle,
  WeatherHazard,
} from '../shared/types.js';
import { SUPPLY_META } from '../shared/types.js';
import {
  computeEdgeTravelCost,
  evaluateNetworkHazards,
  findSafeRoute,
  isEdgeTraversable,
} from './routing.js';

const SIM_MINUTES_PER_TICK = 1.8;
const MAX_MESSAGES = 90;
const MAX_ORDERS = 60;

export class SwarmEngine {
  private state: SimulationState;
  private seq = 1;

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

    const agents: AgentProfile[] = [
      {
        id: 'WeatherSentinel',
        name: 'Weather & Hazard Sentinel',
        role: 'Hydrology, radar & road integrity monitoring',
        state: 'MONITORING',
        lastAction: `Tracking ${hazards.length} active weather cells`,
        lastTick: 0,
        decisionsCount: 0,
      },
      {
        id: 'DemandTriage',
        name: 'Demand & Triage Coordinator',
        role: 'Shelter depletion telemetry & SOS prioritization',
        state: 'ANALYZING',
        lastAction: 'Scanning 6 regional relief zones',
        lastTick: 0,
        decisionsCount: 0,
      },
      {
        id: 'SupplyOptimizer',
        name: 'Supplier & Inventory Optimizer',
        role: 'Multi-hub stock matching & reservation balancing',
        state: 'MONITORING',
        lastAction: 'Indexing 4 regional supply depots',
        lastTick: 0,
        decisionsCount: 0,
      },
      {
        id: 'RouteDispatcher',
        name: 'Route & Fleet Dispatcher',
        role: 'A* hazard-avoiding routing & mid-transit rerouting',
        state: 'ROUTING',
        lastAction: 'Standby for dispatch assignments',
        lastTick: 0,
        decisionsCount: 0,
      },
      {
        id: 'SwarmOrchestrator',
        name: 'Swarm Consensus Orchestrator',
        role: 'Conflict resolution, escalation & fleet coordination',
        state: 'MONITORING',
        lastAction: `Initialized scenario: ${scenario.name}`,
        lastTick: 0,
        decisionsCount: 0,
      },
    ];

    const state: SimulationState = {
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
      agents,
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

    return state;
  }

  private runInitialSweep(): void {
    this.logMessage(
      'SwarmOrchestrator',
      'Swarm',
      'NEGOTIATION',
      'info',
      `Swarm network online under "${SCENARIOS[this.state.scenarioId].name}". Beginning autonomous coordination.`,
    );
    // Run 1 immediate coordination cycle so initial critical zones already get orders & dispatches
    this.runAgentCycle(false);
    this.recomputeMetrics();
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
    const typeDefaults: Record<HazardType, { r: number; sev: number; wind: number; rain: number; exp: number }> = {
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

    // Immediately verify active routes and reroute threatened convoys
    this.rerouteThreatenedVehicles();
    this.recomputeMetrics();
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
    this.recomputeMetrics();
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
      this.rerouteThreatenedVehicles();
    }
    this.recomputeMetrics();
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

    const deficit = Math.max(15, Math.round(zone.targetStock[input.category] - zone.stock[input.category]));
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
      urgencyScore: priorityWeight + Math.round((deficit / Math.max(1, zone.targetStock[input.category])) * 40),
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

    // Immediately run sourcing & dispatch pass so user sees instant autonomous response
    this.runSupplyAndDispatchPass();
    this.recomputeMetrics();
    return order;
  }

  public step(): SimulationState {
    this.state.tick += 1;
    this.state.simTimeIso = this.formatSimIso(this.state.tick);
    this.runAgentCycle(true);
    this.recomputeMetrics();
    return this.state;
  }

  private runAgentCycle(advancePhysics: boolean): void {
    // 1. WeatherSentinel: evolve hazards & check road/corridor integrity
    if (advancePhysics) {
      this.evolveWeatherAndDepletion();
    } else {
      evaluateNetworkHazards(this.state.nodes, this.state.edges, this.state.hazards);
    }

    // 2. RouteDispatcher: mid-transit safety verification & autonomous rerouting
    this.rerouteThreatenedVehicles();

    // 3. Advance vehicle motion, loading, and deliveries
    if (advancePhysics) {
      this.advanceVehicles();
    }

    // 4. DemandTriage: scan zones and generate relief orders when stock falls low
    this.scanDemandTriage();

    // 5. SupplyOptimizer + RouteDispatcher + SwarmOrchestrator: match & dispatch
    this.runSupplyAndDispatchPass();

    // 6. Periodic supplier replenishment every 10 ticks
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
      const names = newlyBlockedEdgeIds
        .map((id) => this.state.edges.find((e) => e.id === id)?.name ?? id)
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

    // Update supplier flood risk based on nearest hazard
    for (const sup of this.state.suppliers) {
      const node = this.state.nodes.find((n) => n.id === sup.nodeId);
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

    // Deplete demand zone supplies and assess isolation
    const categories: SupplyCategory[] = ['medical', 'water', 'rations', 'power', 'shelter'];
    for (const zone of this.state.demandZones) {
      let minRatio = 1;
      for (const cat of categories) {
        zone.stock[cat] = Math.max(0, Math.round((zone.stock[cat] - zone.burnRatePerTick[cat]) * 10) / 10);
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

      // Check reachability from any supplier by road or air
      const reachableByAny = this.state.suppliers.some((sup) => {
        const road = findSafeRoute(sup.nodeId, zone.nodeId, this.state.nodes, this.state.edges, 'road').reachable;
        const amphib = findSafeRoute(sup.nodeId, zone.nodeId, this.state.nodes, this.state.edges, 'amphibious').reachable;
        const air = findSafeRoute(sup.nodeId, zone.nodeId, this.state.nodes, this.state.edges, 'air').reachable;
        return road || amphib || air;
      });
      zone.isolated = !reachableByAny;
    }
  }

  private scanDemandTriage(): void {
    const categories: SupplyCategory[] = ['medical', 'water', 'rations', 'power', 'shelter'];
    let createdCount = 0;

    // Sort zones by lowest minimum stock ratio first
    const orderedZones = [...this.state.demandZones].sort((a, b) => {
      const minA = Math.min(...categories.map((c) => a.stock[c] / a.targetStock[c]));
      const minB = Math.min(...categories.map((c) => b.stock[c] / b.targetStock[c]));
      return minA - minB;
    });

    for (const zone of orderedZones) {
      for (const cat of categories) {
        const incomingQty = this.state.orders
          .filter(
            (o) =>
              o.demandZoneId === zone.id &&
              o.category === cat &&
              o.status !== 'DELIVERED',
          )
          .reduce((sum, o) => sum + o.quantity, 0);

        const projectedRatio = (zone.stock[cat] + incomingQty) / Math.max(1, zone.targetStock[cat]);
        const threshold = zone.priority === 'CRITICAL' ? 0.62 : 0.48;

        if (projectedRatio < threshold) {
          // Cap total concurrent open orders to keep queue realistic
          const activeOpen = this.state.orders.filter((o) => o.status !== 'DELIVERED').length;
          if (activeOpen >= 12) break;

          const deficit = Math.round(zone.targetStock[cat] - (zone.stock[cat] + incomingQty));
          const qty = Math.max(20, Math.min(95, deficit));
          const priority: PriorityLevel =
            zone.stock[cat] / zone.targetStock[cat] < 0.28
              ? 'CRITICAL'
              : zone.stock[cat] / zone.targetStock[cat] < 0.48
                ? 'HIGH'
                : 'MODERATE';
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

  private runSupplyAndDispatchPass(): void {
    const pendingOrders = this.state.orders
      .filter((o) => o.status === 'DETECTED' || o.status === 'SOURCING' || o.status === 'NEGOTIATING' || o.status === 'QUEUED')
      .sort((a, b) => b.urgencyScore - a.urgencyScore);

    if (pendingOrders.length === 0) {
      this.touchAgent('SupplyOptimizer', 'MONITORING', 'Inventory allocations balanced');
      this.touchAgent('RouteDispatcher', 'MONITORING', 'All active convoys on safe paths');
      return;
    }

    for (const order of pendingOrders) {
      const demandZone = this.state.demandZones.find((z) => z.id === order.demandZoneId);
      if (!demandZone) continue;

      const idleVehicles = this.state.vehicles.filter((v) => v.status === 'IDLE');
      if (idleVehicles.length === 0) {
        order.status = 'QUEUED';
        this.touchAgent('SwarmOrchestrator', 'NEGOTIATING', `Queuing ${order.id} — full fleet engaged`);
        continue;
      }

      // Evaluate all feasible (Supplier, Vehicle) pairs
      interface CandidatePlan {
        supplier: SupplierHub;
        vehicle: Vehicle;
        leg1Nodes: string[];
        leg1Edges: string[];
        leg1Min: number;
        leg2Nodes: string[];
        leg2Edges: string[];
        leg2Min: number;
        totalMin: number;
        totalDist: number;
        assignQty: number;
        score: number;
        escalatedCapability: boolean;
      }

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

          const totalMin = Math.round((leg1.estimatedMinutes + leg2.estimatedMinutes + sup.dispatchDelayMin) * 10) / 10;
          const totalDist = Math.round((leg1.totalDistanceKm + leg2.totalDistanceKm) * 10) / 10;
          const fillRatio = assignQty / order.quantity;
          const riskPenalty = (leg2.avgRiskScore + sup.floodRisk) * 0.35;
          // Prefer saving drones/amphibious vehicles for flooded corridors unless road is blocked or urgent
          const assetPreservePenalty =
            veh.capability === 'air' && roadBlockedCount === 0 && order.priority !== 'CRITICAL'
              ? 18
              : veh.capability === 'amphibious' && leg2.maxRiskScore < 40
                ? 8
                : 0;

          const score = fillRatio * 100 - totalMin * 0.9 - riskPenalty - assetPreservePenalty;

          candidates.push({
            supplier: sup,
            vehicle: veh,
            leg1Nodes: leg1.pathNodeIds,
            leg1Edges: leg1.pathEdgeIds,
            leg1Min: leg1.estimatedMinutes,
            leg2Nodes: leg2.pathNodeIds,
            leg2Edges: leg2.pathEdgeIds,
            leg2Min: leg2.estimatedMinutes,
            totalMin,
            totalDist,
            assignQty,
            score,
            escalatedCapability: veh.capability !== 'road' && roadBlockedCount > 0,
          });
        }
      }

      if (candidates.length === 0) {
        order.status = 'QUEUED';
        this.touchAgent(
          'SwarmOrchestrator',
          'ALERTING',
          `No safe corridor or asset available for ${order.id} (${demandZone.name})`,
        );
        continue;
      }

      candidates.sort((a, b) => b.score - a.score);
      const best = candidates[0];

      // Reserve inventory and handle partial capacity split if needed
      best.supplier.reserved[order.category] += best.assignQty;
      const remainder = order.quantity - best.assignQty;
      if (remainder > 0) {
        order.quantity = best.assignQty;
        if (remainder >= 10) {
          // Split remainder into follow-up order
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

      // Assign vehicle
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

      if (veh.currentNodeId === best.supplier.nodeId) {
        // Already at supplier! Load and head straight to demand
        this.loadCargoFromSupplier(veh, best.supplier, order.category, best.assignQty);
        veh.routeNodeIds = best.leg2Nodes;
        veh.routeEdgeIds = best.leg2Edges;
        veh.routeProgressIdx = 0;
        veh.segmentProgress = 0;
        veh.status = 'EN_ROUTE_TO_DEMAND';
        order.status = 'IN_TRANSIT';
      } else {
        veh.routeNodeIds = best.leg1Nodes;
        veh.routeEdgeIds = best.leg1Edges;
        veh.routeProgressIdx = 0;
        veh.segmentProgress = 0;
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
      this.touchAgent(
        'SwarmOrchestrator',
        'EXECUTING',
        `Coordinated ${order.id} via ${veh.callsign}`,
      );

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
  }

  private loadCargoFromSupplier(
    veh: Vehicle,
    supplier: SupplierHub,
    category: SupplyCategory,
    qty: number,
  ): void {
    const safeQty = Math.min(qty, veh.capacity);
    supplier.inventory[category] = Math.max(0, supplier.inventory[category] - safeQty);
    supplier.reserved[category] = Math.max(0, supplier.reserved[category] - safeQty);
    veh.cargo = { [category]: safeQty };
    veh.cargoUnits = safeQty;
  }

  private rerouteThreatenedVehicles(): void {
    for (const veh of this.state.vehicles) {
      if (veh.status !== 'EN_ROUTE_TO_SUPPLIER' && veh.status !== 'EN_ROUTE_TO_DEMAND' && veh.status !== 'REROUTING') {
        continue;
      }
      if (veh.routeEdgeIds.length === 0) continue;

      const remainingEdgeIds = veh.routeEdgeIds.slice(veh.routeProgressIdx);
      const blockedRemaining = remainingEdgeIds.find((edgeId) => {
        const edge = this.state.edges.find((e) => e.id === edgeId);
        return !edge || !isEdgeTraversable(edge, veh.capability);
      });

      if (!blockedRemaining) continue;

      const order = this.state.orders.find((o) => o.id === veh.activeOrderId);
      const targetNodeId =
        veh.status === 'EN_ROUTE_TO_SUPPLIER'
          ? this.state.suppliers.find((s) => s.id === order?.supplierId)?.nodeId
          : this.state.demandZones.find((z) => z.id === order?.demandZoneId)?.nodeId;

      if (!targetNodeId) continue;

      // Start reroute from currentNodeId (or next node if nearly finished with current segment)
      const pivotNodeId =
        veh.segmentProgress >= 0.5 && veh.routeNodeIds[veh.routeProgressIdx + 1]
          ? veh.routeNodeIds[veh.routeProgressIdx + 1]
          : veh.currentNodeId;

      const newRoute = findSafeRoute(
        pivotNodeId,
        targetNodeId,
        this.state.nodes,
        this.state.edges,
        veh.capability,
        veh.speedKmh,
      );

      const blockedEdgeName = this.state.edges.find((e) => e.id === blockedRemaining)?.name ?? blockedRemaining;

      if (newRoute.reachable) {
        veh.currentNodeId = pivotNodeId;
        const pivotNode = this.state.nodes.find((n) => n.id === pivotNodeId);
        if (pivotNode) {
          veh.x = pivotNode.x;
          veh.y = pivotNode.y;
        }
        veh.routeNodeIds = newRoute.pathNodeIds;
        veh.routeEdgeIds = newRoute.pathEdgeIds;
        veh.routeProgressIdx = 0;
        veh.segmentProgress = 0;
        veh.etaMinutes = newRoute.estimatedMinutes;
        veh.rerouteCount += 1;
        this.state.metrics.autonomousReroutes += 1;
        veh.status = 'REROUTING';

        if (order) {
          order.reroutes += 1;
          order.status = 'REROUTED';
          order.estimatedMinutes = newRoute.estimatedMinutes;
        }

        this.touchAgent(
          'RouteDispatcher',
          'ROUTING',
          `Rerouted ${veh.callsign} around ${blockedEdgeName}`,
        );
        this.logMessage(
          'RouteDispatcher',
          'SwarmOrchestrator',
          'AUTONOMOUS_REROUTE',
          'warn',
          `Autonomous Reroute #${this.state.metrics.autonomousReroutes}: ${veh.callsign} avoided ${blockedEdgeName} via ${newRoute.pathNodeIds.length - 1} safe hops (new ETA ${newRoute.estimatedMinutes}m).`,
        );
      } else {
        // Reassign / release order back to swarm if a ground vehicle is trapped
        if (order) {
          if (veh.status === 'EN_ROUTE_TO_SUPPLIER' && order.supplierId) {
            const sup = this.state.suppliers.find((s) => s.id === order.supplierId);
            if (sup) {
              sup.reserved[order.category] = Math.max(0, sup.reserved[order.category] - order.quantity);
            }
          } else if (veh.status === 'EN_ROUTE_TO_DEMAND') {
            // Return cargo virtually to nearest operational supplier? Better: keep order queued & log alert
          }
          order.status = 'QUEUED';
          order.vehicleId = null;
          order.vehicleCallsign = null;
        }
        veh.status = 'IDLE';
        veh.activeOrderId = null;
        veh.cargo = {};
        veh.cargoUnits = 0;
        veh.routeNodeIds = [];
        veh.routeEdgeIds = [];
        this.logMessage(
          'SwarmOrchestrator',
          'Swarm',
          'HAZARD_ALERT',
          'critical',
          `${veh.callsign} trapped by closures near ${blockedEdgeName}; mission ${order?.id ?? ''} returned to Swarm for drone/amphibious reassignment.`,
        );
      }
    }
  }

  private advanceVehicles(): void {
    const nodeMap = new Map(this.state.nodes.map((n) => [n.id, n]));
    const edgeMap = new Map(this.state.edges.map((e) => [e.id, e]));

    for (const veh of this.state.vehicles) {
      if (veh.status === 'REROUTING') {
        const order = this.state.orders.find((o) => o.id === veh.activeOrderId);
        veh.status = order?.supplierId && veh.cargoUnits > 0 ? 'EN_ROUTE_TO_DEMAND' : 'EN_ROUTE_TO_SUPPLIER';
      }

      if (veh.status === 'LOADING') {
        const order = this.state.orders.find((o) => o.id === veh.activeOrderId);
        const supplier = this.state.suppliers.find((s) => s.id === order?.supplierId);
        const demand = this.state.demandZones.find((z) => z.id === order?.demandZoneId);

        if (!order || !supplier || !demand) {
          veh.status = 'IDLE';
          veh.activeOrderId = null;
          continue;
        }

        const routeToDemand = findSafeRoute(
          supplier.nodeId,
          demand.nodeId,
          this.state.nodes,
          this.state.edges,
          veh.capability,
          veh.speedKmh,
        );

        if (!routeToDemand.reachable) {
          supplier.reserved[order.category] = Math.max(0, supplier.reserved[order.category] - order.quantity);
          order.status = 'QUEUED';
          order.vehicleId = null;
          order.vehicleCallsign = null;
          veh.status = 'IDLE';
          veh.activeOrderId = null;
          this.logMessage(
            'RouteDispatcher',
            'SwarmOrchestrator',
            'HAZARD_ALERT',
            'warn',
            `Route from ${supplier.name} to ${demand.name} closed during loading; releasing ${order.id} for swarm reassignment.`,
          );
          continue;
        }

        this.loadCargoFromSupplier(veh, supplier, order.category, order.quantity);
        veh.routeNodeIds = routeToDemand.pathNodeIds;
        veh.routeEdgeIds = routeToDemand.pathEdgeIds;
        veh.routeProgressIdx = 0;
        veh.segmentProgress = 0;
        veh.etaMinutes = routeToDemand.estimatedMinutes;
        veh.status = 'EN_ROUTE_TO_DEMAND';
        order.status = 'IN_TRANSIT';
        continue;
      }

      if (veh.status !== 'EN_ROUTE_TO_SUPPLIER' && veh.status !== 'EN_ROUTE_TO_DEMAND') {
        continue;
      }

      if (veh.routeEdgeIds.length === 0 || veh.routeProgressIdx >= veh.routeEdgeIds.length) {
        this.handleVehicleArrival(veh);
        continue;
      }

      let remainingMinutes = SIM_MINUTES_PER_TICK;
      while (remainingMinutes > 0 && veh.routeProgressIdx < veh.routeEdgeIds.length) {
        const edge = edgeMap.get(veh.routeEdgeIds[veh.routeProgressIdx]);
        const fromNode = nodeMap.get(veh.routeNodeIds[veh.routeProgressIdx]);
        const toNode = nodeMap.get(veh.routeNodeIds[veh.routeProgressIdx + 1]);
        if (!edge || !fromNode || !toNode) break;

        const segMinutes = computeEdgeTravelCost(edge, veh.capability, veh.speedKmh).minutes;
        const leftFrac = 1 - veh.segmentProgress;
        const timeToFinishSeg = leftFrac * segMinutes;

        if (remainingMinutes >= timeToFinishSeg) {
          remainingMinutes -= timeToFinishSeg;
          veh.routeProgressIdx += 1;
          veh.segmentProgress = 0;
          veh.currentNodeId = toNode.id;
          veh.x = toNode.x;
          veh.y = toNode.y;
        } else {
          veh.segmentProgress += remainingMinutes / Math.max(0.1, segMinutes);
          remainingMinutes = 0;
          veh.x = fromNode.x + (toNode.x - fromNode.x) * veh.segmentProgress;
          veh.y = fromNode.y + (toNode.y - fromNode.y) * veh.segmentProgress;
          veh.headingDeg = Math.round(
            (Math.atan2(toNode.y - fromNode.y, toNode.x - fromNode.x) * 180) / Math.PI,
          );
        }
      }

      veh.fuelPct = Math.max(12, Math.round((veh.fuelPct - 0.15) * 10) / 10);

      // Recompute remaining ETA
      let remEta = 0;
      for (let i = veh.routeProgressIdx; i < veh.routeEdgeIds.length; i += 1) {
        const e = edgeMap.get(veh.routeEdgeIds[i]);
        if (!e) continue;
        const segMin = computeEdgeTravelCost(e, veh.capability, veh.speedKmh).minutes;
        remEta += i === veh.routeProgressIdx ? segMin * (1 - veh.segmentProgress) : segMin;
      }
      veh.etaMinutes = Math.round(remEta * 10) / 10;

      if (veh.routeProgressIdx >= veh.routeEdgeIds.length) {
        this.handleVehicleArrival(veh);
      }
    }
  }

  private handleVehicleArrival(veh: Vehicle): void {
    const order = this.state.orders.find((o) => o.id === veh.activeOrderId);
    if (!order) {
      veh.status = 'IDLE';
      veh.activeOrderId = null;
      return;
    }

    if (veh.status === 'EN_ROUTE_TO_SUPPLIER') {
      veh.status = 'LOADING';
      veh.routeNodeIds = [];
      veh.routeEdgeIds = [];
      veh.routeProgressIdx = 0;
      veh.segmentProgress = 0;
      return;
    }

    if (veh.status === 'EN_ROUTE_TO_DEMAND') {
      const zone = this.state.demandZones.find((z) => z.id === order.demandZoneId);
      if (zone) {
        const deliveredQty = veh.cargo[order.category] ?? order.quantity;
        zone.stock[order.category] = Math.min(
          zone.targetStock[order.category] * 1.25,
          Math.round((zone.stock[order.category] + deliveredQty) * 10) / 10,
        );
        this.state.metrics.totalUnitsDelivered += deliveredQty;
      }
      order.status = 'DELIVERED';
      order.deliveredAtTick = this.state.tick;
      veh.deliveriesCompleted += 1;
      veh.cargo = {};
      veh.cargoUnits = 0;
      veh.activeOrderId = null;
      veh.routeNodeIds = [];
      veh.routeEdgeIds = [];
      veh.routeProgressIdx = 0;
      veh.segmentProgress = 0;
      veh.etaMinutes = 0;
      veh.fuelPct = Math.min(100, Math.round(veh.fuelPct + 12)); // rapid refuel at forward staging
      veh.status = 'IDLE';

      this.logMessage(
        'SwarmOrchestrator',
        'Swarm',
        'DELIVERY_COMPLETE',
        'success',
        `${veh.callsign} delivered ${order.quantity} ${SUPPLY_META[order.category].label} to ${order.demandZoneName} (${order.id}).`,
      );
    }
  }

  private replenishSuppliers(): void {
    const cats: SupplyCategory[] = ['medical', 'water', 'rations', 'power', 'shelter'];
    for (const sup of this.state.suppliers) {
      if (sup.floodRisk >= 80) continue;
      for (const cat of cats) {
        const room = sup.capacity[cat] - sup.inventory[cat];
        if (room > 10) {
          sup.inventory[cat] = Math.min(sup.capacity[cat], sup.inventory[cat] + Math.round(room * 0.14));
        }
      }
    }
  }

  private recomputeMetrics(): void {
    const orders = this.state.orders;
    const delivered = orders.filter((o) => o.status === 'DELIVERED');
    const active = orders.filter(
      (o) => o.status === 'DISPATCHED' || o.status === 'IN_TRANSIT' || o.status === 'REROUTED',
    );
    const queued = orders.filter((o) => o.status === 'DETECTED' || o.status === 'SOURCING' || o.status === 'NEGOTIATING' || o.status === 'QUEUED');

    const engagedVehicles = this.state.vehicles.filter((v) => v.status !== 'IDLE').length;
    const blockedCorridors = this.state.edges.filter(
      (e) => e.status === 'BLOCKED' || e.status === 'FLOODED',
    ).length;
    const criticalZones = this.state.demandZones.filter((z) => z.priority === 'CRITICAL').length;

    const avgRespTicks =
      delivered.length > 0
        ? delivered.reduce((s, o) => s + ((o.deliveredAtTick ?? o.createdAtTick) - o.createdAtTick), 0) /
          delivered.length
        : 0;

    const healthPct = Math.max(
      15,
      Math.round(((this.state.edges.length - blockedCorridors) / Math.max(1, this.state.edges.length)) * 100),
    );

    const riskAvg = Math.round(
      this.state.edges.reduce((s, e) => s + e.riskScore, 0) / Math.max(1, this.state.edges.length),
    );

    this.state.metrics.ordersTotal = orders.length;
    this.state.metrics.ordersDelivered = delivered.length;
    this.state.metrics.ordersActive = active.length;
    this.state.metrics.ordersQueued = queued.length;
    this.state.metrics.fulfillmentRatePct =
      orders.length > 0 ? Math.round((delivered.length / orders.length) * 100) : 100;
    this.state.metrics.avgResponseMinutes = Math.round(avgRespTicks * SIM_MINUTES_PER_TICK * 10) / 10;
    this.state.metrics.fleetUtilizationPct = Math.round(
      (engagedVehicles / Math.max(1, this.state.vehicles.length)) * 100,
    );
    this.state.metrics.blockedCorridors = blockedCorridors;
    this.state.metrics.criticalZonesCount = criticalZones;
    this.state.metrics.networkHealthPct = healthPct;

    if (
      this.state.metrics.throughputHistory.length === 0 ||
      this.state.metrics.throughputHistory[this.state.metrics.throughputHistory.length - 1].tick !==
        this.state.tick
    ) {
      this.state.metrics.throughputHistory.push({
        tick: this.state.tick,
        delivered: delivered.length,
        active: active.length,
        risk: riskAvg,
      });
      if (this.state.metrics.throughputHistory.length > 36) {
        this.state.metrics.throughputHistory.shift();
      }
    }

    if (criticalZones >= 3 || blockedCorridors >= 9) {
      this.state.threatLevel = 'CRITICAL';
    } else if (criticalZones >= 2 || blockedCorridors >= 5) {
      this.state.threatLevel = 'SEVERE';
    } else if (blockedCorridors >= 2 || this.state.hazards.length >= 2) {
      this.state.threatLevel = 'ELEVATED';
    } else {
      this.state.threatLevel = 'LOW';
    }
  }

  public executeOperatorCommand(
    rawCommand: string,
    operatorLabel?: string,
  ): { reply: string; state: SimulationState } {
    const cmd = rawCommand.trim();
    const lower = cmd.toLowerCase();

    this.logMessage(
      'Operator',
      'SwarmOrchestrator',
      'OPERATOR_CMD',
      'info',
      operatorLabel ? `[${operatorLabel}] ${cmd}` : cmd,
    );

    if (!cmd) {
      return { reply: 'Enter a directive such as "status", "send 60 medical to St. Jude", "flood eastport", or "reroute".', state: this.state };
    }

    if (lower.includes('pause') || lower === 'stop') {
      this.setRunning(false);
      const reply = 'Simulation paused. Swarm agents holding current positions.';
      this.logMessage('SwarmOrchestrator', 'Swarm', 'OPERATOR_CMD', 'info', reply);
      return { reply, state: this.state };
    }

    if (lower.includes('resume') || lower === 'play' || lower === 'start') {
      this.setRunning(true);
      const reply = 'Simulation resumed. Autonomous swarm telemetry active.';
      this.logMessage('SwarmOrchestrator', 'Swarm', 'OPERATOR_CMD', 'info', reply);
      return { reply, state: this.state };
    }

    if (lower.includes('clear hazard') || lower.includes('reset weather')) {
      this.state.hazards = [];
      for (const e of this.state.edges) e.manualBlocked = false;
      evaluateNetworkHazards(this.state.nodes, this.state.edges, this.state.hazards);
      this.recomputeMetrics();
      const reply = 'All weather hazards and manual roadblocks cleared. Full corridor network open.';
      this.logMessage('WeatherSentinel', 'Swarm', 'HAZARD_ALERT', 'success', reply);
      return { reply, state: this.state };
    }

    if (lower.includes('reroute') || lower.includes('rebalance')) {
      this.rerouteThreatenedVehicles();
      this.runSupplyAndDispatchPass();
      this.recomputeMetrics();
      const reply = `Swarm re-evaluated all active routes and pending orders (${this.state.metrics.ordersActive} active, ${this.state.metrics.ordersQueued} queued).`;
      this.logMessage('RouteDispatcher', 'SwarmOrchestrator', 'ROUTE_PLAN', 'info', reply);
      return { reply, state: this.state };
    }

    // Match hazard creation commands: flood / storm / landslide / block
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

      const targetNode = this.findMatchingNode(lower) ?? this.state.nodes[Math.floor(this.state.nodes.length / 2)];
      const h = this.addHazard({
        name: `Directed ${hazardType.replace('_', ' ')} (${targetNode.name})`,
        type: hazardType,
        x: targetNode.x,
        y: targetNode.y,
      });
      const reply = `Injected ${h.type} near ${targetNode.name}: ${h.affectedEdgeIds.length} corridors affected; swarm rerouted active convoys.`;
      return { reply, state: this.state };
    }

    // Match dispatch / send / supply orders
    if (
      lower.includes('send') ||
      lower.includes('dispatch') ||
      lower.includes('deliver') ||
      lower.includes('need') ||
      lower.includes('sos')
    ) {
      const zone = this.findMatchingDemandZone(lower) ?? this.state.demandZones[0];
      const cat = this.findMatchingCategory(lower) ?? 'medical';
      const qtyMatch = lower.match(/\b(\d{2,3})\b/);
      const quantity = qtyMatch ? Number(qtyMatch[1]) : 60;
      const order = this.injectOrder({
        demandZoneId: zone.id,
        category: cat,
        quantity,
        priority: 'CRITICAL',
        notes: `Operator directive: "${cmd}"`,
      });
      const reply = order
        ? `Order ${order.id} (${order.quantity} ${SUPPLY_META[cat].label} -> ${zone.name}) processed: status ${order.status}${order.vehicleCallsign ? ` via ${order.vehicleCallsign}` : ''}.`
        : 'Unable to parse target relief zone.';
      return { reply, state: this.state };
    }

    // Default: sitrep / briefing
    const criticalNames = this.state.demandZones
      .filter((z) => z.priority === 'CRITICAL')
      .map((z) => z.name)
      .join(', ');
    const reply = `SITREP T+${this.state.tick}: Threat=${this.state.threatLevel}, Network Health=${this.state.metrics.networkHealthPct}%, Active Convoys=${this.state.metrics.ordersActive}, Delivered=${this.state.metrics.ordersDelivered}, Reroutes=${this.state.metrics.autonomousReroutes}. Critical zones: ${criticalNames || 'None'}.`;
    this.logMessage('SwarmOrchestrator', 'Swarm', 'OPERATOR_CMD', 'info', reply);
    return { reply, state: this.state };
  }

  private findMatchingDemandZone(text: string): DemandZone | undefined {
    const keywords: Array<[string[], string]> = [
      [['jude', 'hospital', 'trauma'], 'DEM-HOSP'],
      [['river', 'camp', 'evac'], 'DEM-RIVER'],
      [['oak', 'valley'], 'DEM-VALLEY'],
      [['eastport', 'port', 'civic'], 'DEM-PORT'],
      [['pine', 'ridge'], 'DEM-RIDGE'],
      [['southgate', 'clinic', 'south'], 'DEM-SOUTH'],
    ];
    for (const [keys, id] of keywords) {
      if (keys.some((k) => text.includes(k))) {
        return this.state.demandZones.find((z) => z.id === id);
      }
    }
    return undefined;
  }

  private findMatchingNode(text: string): MapNode | undefined {
    const zone = this.findMatchingDemandZone(text);
    if (zone) return this.state.nodes.find((n) => n.id === zone.nodeId);
    return this.state.nodes.find(
      (n) =>
        text.includes(n.name.toLowerCase()) ||
        n.name
          .toLowerCase()
          .split(' ')
          .some((w) => w.length > 3 && text.includes(w)),
    );
  }

  private findMatchingCategory(text: string): SupplyCategory | undefined {
    if (text.includes('med') || text.includes('trauma') || text.includes('kit')) return 'medical';
    if (text.includes('water') || text.includes('h2o')) return 'water';
    if (text.includes('food') || text.includes('ration') || text.includes('meal')) return 'rations';
    if (text.includes('power') || text.includes('gen') || text.includes('fuel')) return 'power';
    if (text.includes('shelter') || text.includes('tarp') || text.includes('blanket')) return 'shelter';
    return undefined;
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
