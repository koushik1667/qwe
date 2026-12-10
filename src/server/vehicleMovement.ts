import type {
  AgentId,
  AgentProfile,
  MessageKind,
  ReliefOrder,
  SimulationState,
  SupplierHub,
  SupplyCategory,
  SwarmMessage,
  Vehicle,
} from '../shared/types.js';
import { SUPPLY_META } from '../shared/types.js';
import { computeEdgeTravelCost, findSafeRoute, isEdgeTraversable } from './routing.js';
import { SIM_MINUTES_PER_TICK } from './simulationMetrics.js';

export interface FleetCallbacks {
  touchAgent: (id: AgentId, agentState: AgentProfile['state'], action: string) => void;
  logMessage: (
    from: AgentId | 'Operator',
    to: AgentId | 'Swarm',
    kind: MessageKind,
    severity: SwarmMessage['severity'],
    summary: string,
  ) => void;
}

/**
 * Transfers cargo from a supplier hub onto a vehicle while releasing its reservation.
 */
export function loadCargoFromSupplier(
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

function releaseTrappedVehicle(
  state: SimulationState,
  veh: Vehicle,
  order: ReliefOrder | undefined,
  blockedEdgeName: string,
  supplierMap: Map<string, SupplierHub>,
  cb: FleetCallbacks,
): void {
  if (order) {
    const sup = order.supplierId ? supplierMap.get(order.supplierId) : undefined;

    if (veh.status === 'EN_ROUTE_TO_SUPPLIER' && sup) {
      sup.reserved[order.category] = Math.max(0, sup.reserved[order.category] - order.quantity);
    } else if (veh.status === 'EN_ROUTE_TO_DEMAND' && veh.cargoUnits > 0) {
      const salvageHub = sup ?? state.suppliers.find((s) => s.operational);
      if (salvageHub) {
        const loadedQty = veh.cargo[order.category] ?? veh.cargoUnits;
        salvageHub.inventory[order.category] = Math.min(
          salvageHub.capacity[order.category],
          salvageHub.inventory[order.category] + loadedQty,
        );
      }
      order.supplierId = null;
      order.supplierName = null;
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
  cb.logMessage(
    'SwarmOrchestrator',
    'Swarm',
    'HAZARD_ALERT',
    'critical',
    `${veh.callsign} trapped by closures near ${blockedEdgeName}; mission ${order?.id ?? ''} returned to Swarm for drone/amphibious reassignment.`,
  );
}

/**
 * Checks every en-route vehicle's remaining path and triggers A* rerouting or cargo release if blocked.
 */
export function rerouteThreatenedFleet(state: SimulationState, cb: FleetCallbacks): void {
  const nodeMap = new Map(state.nodes.map((n) => [n.id, n]));
  const edgeMap = new Map(state.edges.map((e) => [e.id, e]));
  const orderMap = new Map(state.orders.map((o) => [o.id, o]));
  const supplierMap = new Map(state.suppliers.map((s) => [s.id, s]));
  const demandMap = new Map(state.demandZones.map((z) => [z.id, z]));

  for (const veh of state.vehicles) {
    if (
      veh.status !== 'EN_ROUTE_TO_SUPPLIER' &&
      veh.status !== 'EN_ROUTE_TO_DEMAND' &&
      veh.status !== 'REROUTING'
    ) {
      continue;
    }
    if (veh.routeEdgeIds.length === 0) continue;

    let blockedRemaining: string | undefined;
    for (let i = veh.routeProgressIdx; i < veh.routeEdgeIds.length; i += 1) {
      const edgeId = veh.routeEdgeIds[i];
      const edge = edgeMap.get(edgeId);
      if (!edge || !isEdgeTraversable(edge, veh.capability)) {
        blockedRemaining = edgeId;
        break;
      }
    }
    if (!blockedRemaining) continue;

    const order = veh.activeOrderId ? orderMap.get(veh.activeOrderId) : undefined;
    const targetNodeId =
      veh.status === 'EN_ROUTE_TO_SUPPLIER'
        ? (order?.supplierId ? supplierMap.get(order.supplierId)?.nodeId : undefined)
        : (order?.demandZoneId ? demandMap.get(order.demandZoneId)?.nodeId : undefined);
    if (!targetNodeId) continue;

    const pivotNodeId =
      veh.segmentProgress >= 0.5 && veh.routeNodeIds[veh.routeProgressIdx + 1]
        ? veh.routeNodeIds[veh.routeProgressIdx + 1]
        : veh.currentNodeId;

    const newRoute = findSafeRoute(
      pivotNodeId,
      targetNodeId,
      state.nodes,
      state.edges,
      veh.capability,
      veh.speedKmh,
    );
    const blockedEdgeName = edgeMap.get(blockedRemaining)?.name ?? blockedRemaining;

    if (newRoute.reachable) {
      veh.currentNodeId = pivotNodeId;
      const pivotNode = nodeMap.get(pivotNodeId);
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
      state.metrics.autonomousReroutes += 1;
      veh.status = 'REROUTING';

      if (order) {
        order.reroutes += 1;
        order.status = 'REROUTED';
        order.estimatedMinutes = newRoute.estimatedMinutes;
      }

      cb.touchAgent('RouteDispatcher', 'ROUTING', `Rerouted ${veh.callsign} around ${blockedEdgeName}`);
      cb.logMessage(
        'RouteDispatcher',
        'SwarmOrchestrator',
        'AUTONOMOUS_REROUTE',
        'warn',
        `Autonomous Reroute #${state.metrics.autonomousReroutes}: ${veh.callsign} avoided ${blockedEdgeName} via ${newRoute.pathNodeIds.length - 1} safe hops (new ETA ${newRoute.estimatedMinutes}m).`,
      );
    } else {
      releaseTrappedVehicle(state, veh, order, blockedEdgeName, supplierMap, cb);
    }
  }
}

function handleVehicleArrival(
  state: SimulationState,
  veh: Vehicle,
  orderMap: Map<string, ReliefOrder>,
  demandMap: Map<string, (typeof state.demandZones)[number]>,
  cb: FleetCallbacks,
): void {
  const order = veh.activeOrderId ? orderMap.get(veh.activeOrderId) : undefined;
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
    const zone = demandMap.get(order.demandZoneId);
    if (zone) {
      const deliveredQty = veh.cargo[order.category] ?? order.quantity;
      zone.stock[order.category] = Math.min(
        zone.targetStock[order.category] * 1.25,
        Math.round((zone.stock[order.category] + deliveredQty) * 10) / 10,
      );
      state.metrics.totalUnitsDelivered += deliveredQty;
    }
    order.status = 'DELIVERED';
    order.deliveredAtTick = state.tick;
    veh.deliveriesCompleted += 1;
    veh.cargo = {};
    veh.cargoUnits = 0;
    veh.activeOrderId = null;
    veh.routeNodeIds = [];
    veh.routeEdgeIds = [];
    veh.routeProgressIdx = 0;
    veh.segmentProgress = 0;
    veh.etaMinutes = 0;
    veh.fuelPct = Math.min(100, Math.round(veh.fuelPct + 12));
    veh.status = 'IDLE';

    cb.logMessage(
      'SwarmOrchestrator',
      'Swarm',
      'DELIVERY_COMPLETE',
      'success',
      `${veh.callsign} delivered ${order.quantity} ${SUPPLY_META[order.category].label} to ${order.demandZoneName} (${order.id}).`,
    );
  }
}

/**
 * Advances vehicle loading, movement, fuel consumption, ETA recalculation, and deliveries for one tick.
 */
export function advanceFleetStep(state: SimulationState, cb: FleetCallbacks): void {
  const nodeMap = new Map(state.nodes.map((n) => [n.id, n]));
  const edgeMap = new Map(state.edges.map((e) => [e.id, e]));
  const orderMap = new Map(state.orders.map((o) => [o.id, o]));
  const supplierMap = new Map(state.suppliers.map((s) => [s.id, s]));
  const demandMap = new Map(state.demandZones.map((z) => [z.id, z]));

  for (const veh of state.vehicles) {
    if (veh.status === 'REROUTING') {
      const order = veh.activeOrderId ? orderMap.get(veh.activeOrderId) : undefined;
      veh.status = order?.supplierId && veh.cargoUnits > 0 ? 'EN_ROUTE_TO_DEMAND' : 'EN_ROUTE_TO_SUPPLIER';
    }

    if (veh.status === 'LOADING') {
      const order = veh.activeOrderId ? orderMap.get(veh.activeOrderId) : undefined;
      const supplier = order?.supplierId ? supplierMap.get(order.supplierId) : undefined;
      const demand = order ? demandMap.get(order.demandZoneId) : undefined;

      if (!order || !supplier || !demand) {
        veh.status = 'IDLE';
        veh.activeOrderId = null;
        continue;
      }

      const routeToDemand = findSafeRoute(
        supplier.nodeId,
        demand.nodeId,
        state.nodes,
        state.edges,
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
        cb.logMessage(
          'RouteDispatcher',
          'SwarmOrchestrator',
          'HAZARD_ALERT',
          'warn',
          `Route from ${supplier.name} to ${demand.name} closed during loading; releasing ${order.id} for swarm reassignment.`,
        );
        continue;
      }

      loadCargoFromSupplier(veh, supplier, order.category, order.quantity);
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
      handleVehicleArrival(state, veh, orderMap, demandMap, cb);
      continue;
    }

    let remainingMinutes = SIM_MINUTES_PER_TICK;
    while (remainingMinutes > 0 && veh.routeProgressIdx < veh.routeEdgeIds.length) {
      const edge = edgeMap.get(veh.routeEdgeIds[veh.routeProgressIdx]);
      const fromNode = nodeMap.get(veh.routeNodeIds[veh.routeProgressIdx]);
      const toNode = nodeMap.get(veh.routeNodeIds[veh.routeProgressIdx + 1]);
      if (!edge || !fromNode || !toNode) break;

      const segMinutes = computeEdgeTravelCost(edge, veh.capability, veh.speedKmh).minutes;
      const timeToFinishSeg = (1 - veh.segmentProgress) * segMinutes;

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

    let remEta = 0;
    for (let i = veh.routeProgressIdx; i < veh.routeEdgeIds.length; i += 1) {
      const e = edgeMap.get(veh.routeEdgeIds[i]);
      if (!e) continue;
      const segMin = computeEdgeTravelCost(e, veh.capability, veh.speedKmh).minutes;
      remEta += i === veh.routeProgressIdx ? segMin * (1 - veh.segmentProgress) : segMin;
    }
    veh.etaMinutes = Math.round(remEta * 10) / 10;

    if (veh.routeProgressIdx >= veh.routeEdgeIds.length) {
      handleVehicleArrival(state, veh, orderMap, demandMap, cb);
    }
  }
}
