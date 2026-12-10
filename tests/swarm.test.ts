import { describe, expect, it } from 'vitest';
import { INITIAL_EDGES, INITIAL_NODES } from '../src/shared/mapData.js';
import { evaluateNetworkHazards, findSafeRoute } from '../src/server/routing.js';
import { SwarmEngine } from '../src/server/swarmEngine.js';
import type { WeatherHazard } from '../src/shared/types.js';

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

    // Road vehicle from Hospital to Riverside Camp must detour around E-13
    const roadRoute = findSafeRoute('N-DEM-HOSP', 'N-DEM-RIVER', nodes, edges, 'road', 70);
    expect(roadRoute.reachable).toBe(true);
    expect(roadRoute.pathEdgeIds).not.toContain('E-13');

    // Amphibious vehicle can cross flooded Centennial Bridge
    const amphibRoute = findSafeRoute('N-DEM-HOSP', 'N-DEM-RIVER', nodes, edges, 'amphibious', 55);
    expect(amphibRoute.reachable).toBe(true);

    // Air drone flies direct air corridor A-02 completely unaffected by ground flood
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
});

describe('Autonomous Multi-Agent Swarm Engine', () => {
  it('autonomously detects shortages, sources supplies, dispatches vehicles, and completes deliveries', () => {
    const engine = new SwarmEngine('baseline_flood');
    const initial = engine.getState();
    expect(initial.orders.length).toBeGreaterThan(0);
    expect(initial.vehicles.some((v) => v.status !== 'IDLE')).toBe(true);

    // Step simulation through 45 ticks (~80 sim minutes)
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
    // Step a couple ticks so vehicles are mid-route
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
      // Even if all road vehicles were at destination, adding a flood near St. Jude still works cleanly
      const h = engine.addHazard({ type: 'FLOOD', x: 525, y: 175 });
      expect(h.affectedEdgeIds.length).toBeGreaterThan(0);
    }
  });

  it('processes natural-language operator commands and scenario presets', () => {
    const engine = new SwarmEngine('coastal_typhoon');
    expect(engine.getState().scenarioId).toBe('coastal_typhoon');

    const res = engine.executeOperatorCommand('send 55 medical to St. Jude');
    expect(res.reply).toContain('Medical Kits');
    expect(res.state.orders[0].demandZoneId).toBe('DEM-HOSP');

    const sitrep = engine.executeOperatorCommand('sitrep');
    expect(sitrep.reply).toContain('SITREP');
  });
});
