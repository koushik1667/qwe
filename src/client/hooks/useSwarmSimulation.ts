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
import type { SelectedEntity } from '../components/TacticalMap.js';

function cloneState(s: SimulationState): SimulationState {
  if (typeof structuredClone === 'function') {
    return structuredClone(s);
  }
  return JSON.parse(JSON.stringify(s)) as SimulationState;
}

function isJsonResponse(res: Response): boolean {
  return res.ok && (res.headers.get('content-type')?.includes('application/json') ?? false);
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

  const syncLocalEngine = useCallback(() => {
    if (localEngineRef.current) {
      setState(cloneState(localEngineRef.current.getState()));
    }
  }, []);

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

    const connectAuthenticatedStream = async () => {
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
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (active) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';

          for (const frame of frames) {
            const dataLine = frame
              .split('\n')
              .find((line) => line.startsWith('data: '));
            if (!dataLine) continue;
            try {
              const parsed = JSON.parse(dataLine.slice(6)) as SimulationState;
              if (active) {
                setState(parsed);
                setConnected(true);
              }
            } catch {
              // Ignore malformed keepalive frames
            }
          }
        }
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
        void connectAuthenticatedStream();
      })
      .catch(() => {
        activateLocalEngine();
      });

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
        syncLocalEngine();
      }
    }, 150);

    return () => clearInterval(timer);
  }, [operator, localMode, syncLocalEngine]);

  const runApiMutation = useCallback(
    async <T,>(url: string, init: RequestInit, onSuccess: (data: T) => void): Promise<void> => {
      setActionError(null);
      const res = await authedFetch(url, init);
      if (res.status === 401 || res.status === 403) {
        onAuthRejected('Session expired. Please sign in again.');
        return;
      }
      if (!isJsonResponse(res)) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        setActionError(errBody?.error || `Command failed (${res.status})`);
        return;
      }
      onSuccess((await res.json()) as T);
    },
    [authedFetch, onAuthRejected],
  );

  const handleControl = useCallback(
    async (action: 'play' | 'pause' | 'step' | 'speed' | 'reset', speed?: 1 | 2 | 4) => {
      const announceControl = () => {
        const msg =
          action === 'play'
            ? 'Simulation resumed.'
            : action === 'pause'
              ? 'Simulation paused.'
              : action === 'step'
                ? 'Simulation advanced by 1 tick.'
                : action === 'speed' && speed
                  ? `Simulation speed set to ${speed}x.`
                  : 'Scenario reset.';
        setSrAnnouncement(msg);
      };

      if (localMode && localEngineRef.current) {
        const engine = localEngineRef.current;
        if (action === 'play') engine.setRunning(true);
        else if (action === 'pause') engine.setRunning(false);
        else if (action === 'step') engine.step();
        else if (action === 'speed' && speed) engine.setSpeed(speed);
        else if (action === 'reset') engine.loadScenario(engine.getState().scenarioId);
        syncLocalEngine();
        announceControl();
        return;
      }
      await runApiMutation<SimulationState>(
        '/api/control',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, speed }),
        },
        (next) => {
          setState(next);
          announceControl();
        },
      );
    },
    [localMode, runApiMutation, syncLocalEngine],
  );

  const handleScenarioChange = useCallback(
    async (scenarioId: ScenarioPresetId) => {
      if (localMode && localEngineRef.current) {
        localEngineRef.current.loadScenario(scenarioId);
        syncLocalEngine();
        setSelected(null);
        setSrAnnouncement(`Switched scenario to ${scenarioId.replace(/_/g, ' ')}.`);
        return;
      }
      await runApiMutation<SimulationState>(
        `/api/scenarios/${scenarioId}`,
        { method: 'POST' },
        (next) => {
          setState(next);
          setSelected(null);
          setSrAnnouncement(`Switched scenario to ${scenarioId.replace(/_/g, ' ')}.`);
        },
      );
    },
    [localMode, runApiMutation, syncLocalEngine],
  );

  const handleSpawnHazard = useCallback(
    async (type: HazardType, x: number, y: number) => {
      if (localMode && localEngineRef.current) {
        localEngineRef.current.addHazard({ type, x, y });
        syncLocalEngine();
        setSrAnnouncement(`Deployed ${type.replace(/_/g, ' ')} hazard at coordinates ${x}, ${y}.`);
        return;
      }
      await runApiMutation<{ state: SimulationState }>(
        '/api/hazards',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type, x, y }),
        },
        (data) => {
          setState(data.state);
          setSrAnnouncement(`Deployed ${type.replace(/_/g, ' ')} hazard at coordinates ${x}, ${y}.`);
        },
      );
    },
    [localMode, runApiMutation, syncLocalEngine],
  );

  const handleRemoveHazard = useCallback(
    async (id: string) => {
      if (localMode && localEngineRef.current) {
        localEngineRef.current.removeHazard(id);
        syncLocalEngine();
        setSelected((prev) => (prev?.kind === 'hazard' && prev.id === id ? null : prev));
        setSrAnnouncement('Cleared hazard zone.');
        return;
      }
      await runApiMutation<SimulationState>(
        `/api/hazards/${id}`,
        { method: 'DELETE' },
        (next) => {
          setState(next);
          setSelected((prev) => (prev?.kind === 'hazard' && prev.id === id ? null : prev));
          setSrAnnouncement('Cleared hazard zone.');
        },
      );
    },
    [localMode, runApiMutation, syncLocalEngine],
  );

  const handleToggleEdge = useCallback(
    async (id: string) => {
      if (localMode && localEngineRef.current) {
        const edge = localEngineRef.current.toggleEdgeBlock(id);
        syncLocalEngine();
        if (edge) setSrAnnouncement(`Corridor ${edge.name} ${edge.manualBlocked ? 'closed' : 'reopened'}.`);
        return;
      }
      await runApiMutation<{ edge: { name: string; manualBlocked?: boolean }; state: SimulationState }>(
        `/api/edges/${id}/toggle`,
        { method: 'POST' },
        (data) => {
          setState(data.state);
          setSrAnnouncement(
            `Corridor ${data.edge.name} ${data.edge.manualBlocked ? 'closed' : 'reopened'}.`,
          );
        },
      );
    },
    [localMode, runApiMutation, syncLocalEngine],
  );

  const handleCreateOrder = useCallback(
    async (payload: {
      demandZoneId: string;
      category: SupplyCategory;
      quantity: number;
      priority: PriorityLevel;
    }) => {
      if (localMode && localEngineRef.current) {
        localEngineRef.current.injectOrder(payload);
        syncLocalEngine();
        setSrAnnouncement(`Dispatched ${payload.priority} ${payload.category} relief order.`);
        return;
      }
      await runApiMutation<{ state: SimulationState }>(
        '/api/orders',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
        (data) => {
          setState(data.state);
          setSrAnnouncement(`Dispatched ${payload.priority} ${payload.category} relief order.`);
        },
      );
    },
    [localMode, runApiMutation, syncLocalEngine],
  );

  const handleQuickOrder = useCallback(
    (demandZoneId: string, category: SupplyCategory) => {
      void handleCreateOrder({
        demandZoneId,
        category,
        quantity: 55,
        priority: 'CRITICAL',
      });
    },
    [handleCreateOrder],
  );

  const handleSendCommand = useCallback(
    async (command: string): Promise<string | undefined> => {
      if (localMode && localEngineRef.current) {
        const opLabel = operator?.email || operator?.name;
        const result = localEngineRef.current.executeOperatorCommand(command, opLabel);
        setState(cloneState(result.state));
        return result.reply;
      }
      let reply: string | undefined;
      await runApiMutation<{ reply: string; state: SimulationState }>(
        '/api/command',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ command }),
        },
        (data) => {
          setState(data.state);
          reply = data.reply;
        },
      );
      return reply;
    },
    [localMode, operator, runApiMutation],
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
