import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  HazardType,
  PriorityLevel,
  ScenarioPresetId,
  SimulationState,
  SupplyCategory,
} from '@shared/types.js';
import { SwarmEngine } from '../../server/swarmEngine.js';
import type { OperatorSession } from '../components/TopBar.js';
import type { SelectedEntity } from '../components/EntityInspector.js';

function cloneState(s: SimulationState): SimulationState {
  if (typeof structuredClone === 'function') return structuredClone(s);
  return JSON.parse(JSON.stringify(s)) as SimulationState;
}

function isJsonResponse(res: Response): boolean {
  return res.ok && (res.headers.get('content-type')?.includes('application/json') ?? false);
}

async function consumeSseStream(
  body: ReadableStream<Uint8Array>,
  isActive: () => boolean,
  onState: (next: SimulationState) => void,
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (isActive()) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split('\n\n');
    buffer = frames.pop() ?? '';

    for (const frame of frames) {
      const dataLine = frame.split('\n').find((line) => line.startsWith('data: '));
      if (!dataLine) continue;
      try {
        const parsed = JSON.parse(dataLine.slice(6)) as SimulationState;
        if (isActive()) onState(parsed);
      } catch {
        // Ignore malformed keepalive frames
      }
    }
  }
}

interface UseSwarmSimulationArgs {
  operator: OperatorSession | null;
  authedFetch: (input: string, init?: RequestInit) => Promise<Response>;
  onAuthRejected: (reason: string) => void;
}

/**
 * Manages live simulation telemetry via authenticated SSE stream, with automatic
 * in-browser SwarmEngine fallback on static deployments.
 */
export function useSwarmSimulation({
  operator,
  authedFetch,
  onAuthRejected,
}: UseSwarmSimulationArgs) {
  const [state, setState] = useState<SimulationState | null>(null);
  const [connected, setConnected] = useState(false);
  const [selected, setSelected] = useState<SelectedEntity>(null);
  const [localMode, setLocalMode] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [srAnnouncement, setSrAnnouncement] = useState('');
  const localEngineRef = useRef<SwarmEngine | null>(null);

  useEffect(() => {
    if (!operator) {
      setState(null);
      setConnected(false);
      return;
    }

    let active = true;
    const streamController = new AbortController();

    const activateLocalEngine = () => {
      if (!active) return;
      if (!localEngineRef.current) {
        localEngineRef.current = new SwarmEngine('baseline_flood');
      }
      setLocalMode(true);
      setConnected(true);
      setState(cloneState(localEngineRef.current.getState()));
    };

    const connectStream = async () => {
      try {
        const res = await authedFetch('/api/stream', { signal: streamController.signal });
        if (res.status === 401 || res.status === 403) {
          onAuthRejected('Operator session rejected by server. Please sign in again.');
          return;
        }
        if (!res.ok || !res.body) {
          if (active) setConnected(false);
          return;
        }
        if (active) setConnected(true);
        await consumeSseStream(res.body, () => active, (parsed) => {
          setState(parsed);
          setConnected(true);
        });
      } catch (err) {
        if (active && !(err instanceof DOMException && err.name === 'AbortError')) {
          setConnected(false);
        }
      }
    };

    authedFetch('/api/state')
      .then(async (r) => {
        if (r.status === 401 || r.status === 403) {
          const body = (await r.json().catch(() => null)) as { error?: string } | null;
          onAuthRejected(body?.error || 'Authentication required to access command telemetry.');
          return;
        }
        const hasJsonContent = r.headers.get('content-type')?.includes('application/json') ?? false;
        if (!hasJsonContent || r.status === 404) {
          activateLocalEngine();
          return;
        }
        if (!r.ok) {
          const body = (await r.json().catch(() => null)) as { error?: string } | null;
          if (active) setActionError(body?.error || `Telemetry server error (${r.status})`);
          return;
        }
        const data = (await r.json()) as SimulationState;
        if (!active) return;
        setLocalMode(false);
        setState(data);
        void connectStream();
      })
      .catch(activateLocalEngine);

    return () => {
      active = false;
      streamController.abort();
    };
  }, [operator, authedFetch, onAuthRejected]);

  useEffect(() => {
    if (!operator || !localMode) return;
    let lastStepAt = Date.now();
    const timer = setInterval(() => {
      const engine = localEngineRef.current;
      if (!engine) return;
      const st = engine.getState();
      if (!st.running) return;
      const intervalMs = 1100 / st.speedMultiplier;
      const now = Date.now();
      if (now - lastStepAt >= intervalMs) {
        lastStepAt = now;
        engine.step();
        setState(cloneState(engine.getState()));
      }
    }, 150);
    return () => clearInterval(timer);
  }, [operator, localMode]);

  const executeAction = useCallback(
    async <T,>(
      localOp: (engine: SwarmEngine) => T,
      apiReq: { url: string; method?: string; body?: unknown },
      extractResult: (payload: unknown) => { nextState: SimulationState; result: T },
      onApplied?: (result: T) => void,
    ): Promise<T | undefined> => {
      if (localMode && localEngineRef.current) {
        const result = localOp(localEngineRef.current);
        setState(cloneState(localEngineRef.current.getState()));
        onApplied?.(result);
        return result;
      }

      setActionError(null);
      const init: RequestInit = { method: apiReq.method ?? 'POST' };
      if (apiReq.body !== undefined) {
        init.headers = { 'Content-Type': 'application/json' };
        init.body = JSON.stringify(apiReq.body);
      }
      const res = await authedFetch(apiReq.url, init);
      if (res.status === 401 || res.status === 403) {
        onAuthRejected('Session expired. Please sign in again.');
        return undefined;
      }
      if (!isJsonResponse(res)) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        setActionError(errBody?.error || `Command failed (${res.status})`);
        return undefined;
      }
      const { nextState, result } = extractResult(await res.json());
      setState(nextState);
      onApplied?.(result);
      return result;
    },
    [localMode, authedFetch, onAuthRejected],
  );

  const handleControl = useCallback(
    async (action: 'play' | 'pause' | 'step' | 'speed' | 'reset', speed?: 1 | 2 | 4) => {
      const message =
        action === 'play'
          ? 'Simulation resumed.'
          : action === 'pause'
            ? 'Simulation paused.'
            : action === 'step'
              ? 'Simulation advanced by 1 tick.'
              : action === 'speed' && speed
                ? `Simulation speed set to ${speed}x.`
                : 'Scenario reset.';

      await executeAction(
        (engine) => {
          if (action === 'play') engine.setRunning(true);
          else if (action === 'pause') engine.setRunning(false);
          else if (action === 'step') engine.step();
          else if (action === 'speed' && speed) engine.setSpeed(speed);
          else if (action === 'reset') engine.loadScenario(engine.getState().scenarioId);
        },
        { url: '/api/control', body: { action, speed } },
        (payload) => ({ nextState: payload as SimulationState, result: undefined }),
        () => setSrAnnouncement(message),
      );
    },
    [executeAction],
  );

  const handleScenarioChange = useCallback(
    async (scenarioId: ScenarioPresetId) => {
      await executeAction(
        (engine) => {
          engine.loadScenario(scenarioId);
        },
        { url: `/api/scenarios/${scenarioId}` },
        (payload) => ({ nextState: payload as SimulationState, result: undefined }),
        () => {
          setSelected(null);
          setSrAnnouncement(`Switched scenario to ${scenarioId.replace(/_/g, ' ')}.`);
        },
      );
    },
    [executeAction],
  );

  const handleSpawnHazard = useCallback(
    async (type: HazardType, x: number, y: number) => {
      await executeAction(
        (engine) => {
          engine.addHazard({ type, x, y });
        },
        { url: '/api/hazards', body: { type, x, y } },
        (payload) => ({ nextState: (payload as { state: SimulationState }).state, result: undefined }),
        () => setSrAnnouncement(`Deployed ${type.replace(/_/g, ' ')} hazard at coordinates ${x}, ${y}.`),
      );
    },
    [executeAction],
  );

  const handleRemoveHazard = useCallback(
    async (id: string) => {
      await executeAction(
        (engine) => {
          engine.removeHazard(id);
        },
        { url: `/api/hazards/${id}`, method: 'DELETE' },
        (payload) => ({ nextState: payload as SimulationState, result: undefined }),
        () => {
          setSelected((prev) => (prev?.kind === 'hazard' && prev.id === id ? null : prev));
          setSrAnnouncement('Cleared hazard zone.');
        },
      );
    },
    [executeAction],
  );

  const handleToggleEdge = useCallback(
    async (id: string) => {
      await executeAction(
        (engine) => engine.toggleEdgeBlock(id),
        { url: `/api/edges/${id}/toggle` },
        (payload) => {
          const data = payload as { edge: { name: string; manualBlocked?: boolean }; state: SimulationState };
          return { nextState: data.state, result: data.edge };
        },
        (edge) => {
          if (edge) setSrAnnouncement(`Corridor ${edge.name} ${edge.manualBlocked ? 'closed' : 'reopened'}.`);
        },
      );
    },
    [executeAction],
  );

  const handleCreateOrder = useCallback(
    async (payload: {
      demandZoneId: string;
      category: SupplyCategory;
      quantity: number;
      priority: PriorityLevel;
    }) => {
      await executeAction(
        (engine) => {
          engine.injectOrder(payload);
        },
        { url: '/api/orders', body: payload },
        (res) => ({ nextState: (res as { state: SimulationState }).state, result: undefined }),
        () => setSrAnnouncement(`Dispatched ${payload.priority} ${payload.category} relief order.`),
      );
    },
    [executeAction],
  );

  const handleQuickOrder = useCallback(
    (demandZoneId: string, category: SupplyCategory) => {
      void handleCreateOrder({ demandZoneId, category, quantity: 55, priority: 'CRITICAL' });
    },
    [handleCreateOrder],
  );

  const handleSendCommand = useCallback(
    async (command: string): Promise<string | undefined> => {
      const opLabel = operator?.email || operator?.name;
      return executeAction(
        (engine) => engine.executeOperatorCommand(command, opLabel).reply,
        { url: '/api/command', body: { command } },
        (res) => {
          const data = res as { reply: string; state: SimulationState };
          return { nextState: data.state, result: data.reply };
        },
      );
    },
    [executeAction, operator],
  );

  return {
    state,
    connected,
    selected,
    setSelected,
    actionError,
    srAnnouncement,
    dismissActionError: () => setActionError(null),
    handleControl,
    handleScenarioChange,
    handleSpawnHazard,
    handleRemoveHazard,
    handleToggleEdge,
    handleCreateOrder,
    handleQuickOrder,
    handleSendCommand,
  };
}
