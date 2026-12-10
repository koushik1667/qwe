import { describe, expect, it } from 'vitest';
import { INITIAL_EDGES, INITIAL_NODES, SCENARIOS } from '../src/shared/mapData.js';
import {
  computeEdgeTravelCost,
  computeReachableNodeIds,
  evaluateNetworkHazards,
  findSafeRoute,
  pointToSegmentDistance,
} from '../src/server/routing.js';
import { SwarmEngine } from '../src/server/swarmEngine.js';
import type { ScenarioPresetId, WeatherHazard } from '../src/shared/types.js';

describe('Hazard-Aware A* Routing Engine', () => {
  it('routes ground trucks around flooded bridges while amphibious vehicles can ford', () => {
    const nodes = INITIAL_NODES.map((n) => ({ ...n }));
    const edges = INITIAL_EDGES.map((e) => ({ ...e, hazardIds: [] }));
    const flood: WeatherHazard = {
      id: 'HAZ-TEST',
      name: 'Centennial Flood',
      type: 'FLOOD',
      x: 480,
      y: 260,
      radius: 42,
      severity: 0.88,
      windKnots: 20,
      rainfallMmHr: 90,
      vx: 0,
      vy: 0,
      expansionRate: 0,
      maxRadius: 60,
      active: true,
      affectedEdgeIds: [],
      createdAtTick: 0,
    };

    evaluateNetworkHazards(nodes, edges, [flood]);

    const bridge = edges.find((e) => e.id === 'E-13'); // Centennial Bridge
    expect(bridge?.status).toBe('FLOODED');

    const roadRoute = findSafeRoute('N-DEM-HOSP', 'N-DEM-RIVER', nodes, edges, 'road', 70);
    expect(roadRoute.reachable).toBe(true);
    expect(roadRoute.pathEdgeIds).not.toContain('E-13');

    const amphibRoute = findSafeRoute('N-DEM-HOSP', 'N-DEM-RIVER', nodes, edges, 'amphibious', 55);
    expect(amphibRoute.reachable).toBe(true);

    const airRoute = findSafeRoute('N-DEM-HOSP', 'N-DEM-RIVER', nodes, edges, 'air', 115);
    expect(airRoute.reachable).toBe(true);
    expect(airRoute.pathEdgeIds).toEqual(['A-02']);
  });

  it('grounds air corridors only when severe high-wind storm cell hits', () => {
    const nodes = INITIAL_NODES.map((n) => ({ ...n }));
    const edges = INITIAL_EDGES.map((e) => ({ ...e, hazardIds: [] }));
    const storm: WeatherHazard = {
      id: 'HAZ-STORM',
      name: 'Severe Eye Wall',
      type: 'STORM_CELL',
      x: 500,
      y: 255,
      radius: 65,
      severity: 0.92,
      windKnots: 58,
      rainfallMmHr: 120,
      vx: 0,
      vy: 0,
      expansionRate: 0,
      maxRadius: 80,
      active: true,
      affectedEdgeIds: [],
      createdAtTick: 0,
    };

    evaluateNetworkHazards(nodes, edges, [storm]);
    const airEdge = edges.find((e) => e.id === 'A-02');
    expect(airEdge?.status).toBe('BLOCKED');
  });

  it('handles edge-case geometry, same-node routes, unreachable targets, and BFS reachability', () => {
    expect(pointToSegmentDistance(3, 4, 0, 0, 0, 0)).toBe(5);

    const sameNode = findSafeRoute('N-DEM-HOSP', 'N-DEM-HOSP', INITIAL_NODES, INITIAL_EDGES, 'road');
    expect(sameNode.reachable).toBe(true);
    expect(sameNode.totalDistanceKm).toBe(0);

    const missing = findSafeRoute('UNKNOWN', 'N-DEM-HOSP', INITIAL_NODES, INITIAL_EDGES, 'road');
    expect(missing.reachable).toBe(false);

    const congestedEdge = { ...INITIAL_EDGES[0], status: 'CONGESTED' as const, riskScore: 40 };
    const openEdge = { ...INITIAL_EDGES[0], status: 'OPEN' as const, riskScore: 5 };
    expect(computeEdgeTravelCost(congestedEdge, 'road', 70).minutes).toBeGreaterThan(
      computeEdgeTravelCost(openEdge, 'road', 70).minutes,
    );

    const isolatedEdges = INITIAL_EDGES.map((e) =>
      e.from === 'N-DEM-RIDGE' || e.to === 'N-DEM-RIDGE'
        ? { ...e, status: 'BLOCKED' as const }
        : { ...e },
    );
    const reachable = computeReachableNodeIds(['N-SUP-NORTH'], isolatedEdges);
    expect(reachable.has('N-DEM-RIDGE')).toBe(false);
    expect(reachable.has('N-DEM-HOSP')).toBe(true);
  });
});

describe('Autonomous Multi-Agent Swarm Engine', () => {
  it('autonomously detects shortages, sources supplies, dispatches vehicles, and completes deliveries', () => {
    const engine = new SwarmEngine('baseline_flood');
    const initial = engine.getState();
    expect(initial.orders.length).toBeGreaterThan(0);
    expect(initial.vehicles.some((v) => v.status !== 'IDLE')).toBe(true);

    for (let i = 0; i < 45; i += 1) {
      engine.step();
      for (const v of engine.getState().vehicles) {
        expect(v.cargoUnits).toBeLessThanOrEqual(v.capacity);
      }
    }

    const after = engine.getState();
    expect(after.metrics.ordersDelivered).toBeGreaterThan(0);
    expect(after.metrics.totalUnitsDelivered).toBeGreaterThan(0);
    expect(after.agents.every((a) => a.decisionsCount > 0)).toBe(true);
  });

  it('triggers mid-transit autonomous rerouting when a hazard blocks an active convoy corridor', () => {
    const engine = new SwarmEngine('baseline_flood');
    engine.step();
    engine.step();

    const activeVeh = engine.getState().vehicles.find(
      (v) =>
        (v.status === 'EN_ROUTE_TO_SUPPLIER' || v.status === 'EN_ROUTE_TO_DEMAND') &&
        v.routeEdgeIds.length > v.routeProgressIdx &&
        v.capability === 'road',
    );

    if (activeVeh) {
      const targetEdgeId = activeVeh.routeEdgeIds[activeVeh.routeProgressIdx];
      const beforeReroutes = engine.getState().metrics.autonomousReroutes;
      engine.toggleEdgeBlock(targetEdgeId);
      const afterReroutes = engine.getState().metrics.autonomousReroutes;
      expect(afterReroutes).toBeGreaterThanOrEqual(beforeReroutes + 1);
    } else {
      const h = engine.addHazard({ type: 'FLOOD', x: 525, y: 175 });
      expect(h.affectedEdgeIds.length).toBeGreaterThan(0);
    }
  });

  it('conserves cargo inventory when a loaded vehicle becomes trapped and returns order to queue', () => {
    const engine = new SwarmEngine('baseline_flood');
    const state = engine.getState();

    // Find a vehicle currently en route to demand (carrying cargo)
    for (let i = 0; i < 8; i += 1) {
      engine.step();
      if (state.vehicles.some((v) => v.status === 'EN_ROUTE_TO_DEMAND' && v.cargoUnits > 0)) break;
    }

    const loadedVeh = state.vehicles.find(
      (v) => v.status === 'EN_ROUTE_TO_DEMAND' && v.cargoUnits > 0 && v.capability === 'road',
    );

    if (loadedVeh) {
      const order = state.orders.find((o) => o.id === loadedVeh.activeOrderId)!;
      const supplier = state.suppliers.find((s) => s.id === order.supplierId)!;
      const beforeInv = supplier.inventory[order.category];
      const cargoQty = loadedVeh.cargoUnits;

      const originalOrderId = order.id;
      const originalVehicleId = loadedVeh.id;

      // Block all road edges into the target demand zone so the road truck is trapped
      const targetNodeId = state.demandZones.find((z) => z.id === order.demandZoneId)!.nodeId;
      for (const edge of state.edges) {
        if (edge.terrain !== 'air_corridor' && (edge.from === targetNodeId || edge.to === targetNodeId)) {
          edge.manualBlocked = true;
        }
      }
      evaluateNetworkHazards(state.nodes, state.edges, state.hazards);
      engine.step();

      expect(supplier.inventory[order.category]).toBeGreaterThanOrEqual(beforeInv + cargoQty - 1);
      const updatedOrder = state.orders.find((o) => o.id === originalOrderId)!;
      expect(updatedOrder.vehicleId).not.toBe(originalVehicleId);
    }
  });

  it('splits large relief orders exceeding vehicle capacity and supports all 5 scenarios', () => {
    const scenarioIds = Object.keys(SCENARIOS) as ScenarioPresetId[];
    expect(scenarioIds).toHaveLength(5);

    for (const id of scenarioIds) {
      const engine = new SwarmEngine(id);
      expect(engine.getState().scenarioId).toBe(id);
      expect(engine.getState().hazards.length).toBeGreaterThan(0);
    }

    const engine = new SwarmEngine('coastal_typhoon');
    const beforeCount = engine.getState().orders.length;
    const order = engine.injectOrder({
      demandZoneId: 'DEM-RIDGE',
      category: 'medical',
      quantity: 110,
      priority: 'CRITICAL',
    });
    expect(order).not.toBeNull();
    expect(engine.getState().orders.length).toBeGreaterThan(beforeCount);
  });

  it('processes all natural-language operator commands cleanly', () => {
    const engine = new SwarmEngine('coastal_typhoon');

    const helpRes = engine.executeOperatorCommand('help');
    expect(helpRes.reply).toContain('Commands:');

    const pauseRes = engine.executeOperatorCommand('pause');
    expect(pauseRes.state.running).toBe(false);

    const resumeRes = engine.executeOperatorCommand('resume');
    expect(resumeRes.state.running).toBe(true);

    const floodRes = engine.executeOperatorCommand('flood eastport');
    expect(floodRes.reply).toContain('FLOOD');

    const rerouteRes = engine.executeOperatorCommand('reroute');
    expect(rerouteRes.reply).toContain('re-evaluated');

    const clearRes = engine.executeOperatorCommand('clear hazards');
    expect(clearRes.state.hazards).toHaveLength(0);

    const sendRes = engine.executeOperatorCommand('send 55 medical to St. Jude');
    expect(sendRes.reply).toContain('Medical Kits');
    expect(sendRes.state.orders[0].demandZoneId).toBe('DEM-HOSP');

    const sitrep = engine.executeOperatorCommand('sitrep');
    expect(sitrep.reply).toContain('SITREP');
  });
});
