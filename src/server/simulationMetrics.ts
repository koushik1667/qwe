import type { AgentProfile, SimulationState } from '../shared/types.js';

export const SIM_MINUTES_PER_TICK = 1.8;

/**
 * Creates the five autonomous swarm agent profiles for a newly initialized scenario.
 */
export function createInitialAgentProfiles(
  hazardCount: number,
  scenarioName: string,
): AgentProfile[] {
  return [
    {
      id: 'WeatherSentinel',
      name: 'Weather & Hazard Sentinel',
      role: 'Hydrology, radar & road integrity monitoring',
      state: 'MONITORING',
      lastAction: `Tracking ${hazardCount} active weather cells`,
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
      lastAction: `Initialized scenario: ${scenarioName}`,
      lastTick: 0,
      decisionsCount: 0,
    },
  ];
}

/**
 * Recomputes all simulation KPIs, throughput history, and overall threat level in a single pass.
 */
export function recomputeSimulationMetrics(state: SimulationState): void {
  let deliveredCount = 0;
  let activeCount = 0;
  let queuedCount = 0;
  let respTicksSum = 0;

  for (const o of state.orders) {
    if (o.status === 'DELIVERED') {
      deliveredCount += 1;
      respTicksSum += (o.deliveredAtTick ?? o.createdAtTick) - o.createdAtTick;
    } else if (o.status === 'DISPATCHED' || o.status === 'IN_TRANSIT' || o.status === 'REROUTED') {
      activeCount += 1;
    } else {
      queuedCount += 1;
    }
  }

  let engagedVehicles = 0;
  for (const v of state.vehicles) {
    if (v.status !== 'IDLE') engagedVehicles += 1;
  }

  let blockedCorridors = 0;
  let riskSum = 0;
  for (const e of state.edges) {
    if (e.status === 'BLOCKED' || e.status === 'FLOODED') blockedCorridors += 1;
    riskSum += e.riskScore;
  }

  let criticalZones = 0;
  for (const z of state.demandZones) {
    if (z.priority === 'CRITICAL') criticalZones += 1;
  }

  const avgRespTicks = deliveredCount > 0 ? respTicksSum / deliveredCount : 0;
  const edgeTotal = Math.max(1, state.edges.length);
  const healthPct = Math.max(15, Math.round(((state.edges.length - blockedCorridors) / edgeTotal) * 100));
  const riskAvg = Math.round(riskSum / edgeTotal);

  state.metrics.ordersTotal = state.orders.length;
  state.metrics.ordersDelivered = deliveredCount;
  state.metrics.ordersActive = activeCount;
  state.metrics.ordersQueued = queuedCount;
  state.metrics.fulfillmentRatePct =
    state.orders.length > 0 ? Math.round((deliveredCount / state.orders.length) * 100) : 100;
  state.metrics.avgResponseMinutes = Math.round(avgRespTicks * SIM_MINUTES_PER_TICK * 10) / 10;
  state.metrics.fleetUtilizationPct = Math.round(
    (engagedVehicles / Math.max(1, state.vehicles.length)) * 100,
  );
  state.metrics.blockedCorridors = blockedCorridors;
  state.metrics.criticalZonesCount = criticalZones;
  state.metrics.networkHealthPct = healthPct;

  const history = state.metrics.throughputHistory;
  if (history.length === 0 || history[history.length - 1].tick !== state.tick) {
    history.push({
      tick: state.tick,
      delivered: deliveredCount,
      active: activeCount,
      risk: riskAvg,
    });
    if (history.length > 36) history.shift();
  }

  if (criticalZones >= 3 || blockedCorridors >= 9) {
    state.threatLevel = 'CRITICAL';
  } else if (criticalZones >= 2 || blockedCorridors >= 5) {
    state.threatLevel = 'SEVERE';
  } else if (blockedCorridors >= 2 || state.hazards.length >= 2) {
    state.threatLevel = 'ELEVATED';
  } else {
    state.threatLevel = 'LOW';
  }
}
