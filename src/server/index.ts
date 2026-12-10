import express, { type Request, type Response } from 'express';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCENARIOS } from '../shared/mapData.js';
import type { HazardType, PriorityLevel, ScenarioPresetId, SupplyCategory } from '../shared/types.js';
import { createFirebaseAuthMiddleware, getFirebaseServerConfig } from './firebaseAuth.js';
import { SwarmEngine } from './swarmEngine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

try {
  process.loadEnvFile?.(path.join(rootDir, '.env'));
} catch {
  // .env is optional
}

export function createApp() {
  const app = express();
  const engine = new SwarmEngine('baseline_flood');
  const sseClients = new Set<Response>();

  app.use(cors());
  app.use(express.json());

  const broadcastState = () => {
    if (sseClients.size === 0) return;
    const payload = `data: ${JSON.stringify(engine.getState())}\n\n`;
    for (const res of sseClients) {
      try {
        res.write(payload);
      } catch {
        sseClients.delete(res);
      }
    }
  };

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, tick: engine.getState().tick, running: engine.getState().running });
  });

  app.get('/api/auth/config', (_req: Request, res: Response) => {
    res.json(getFirebaseServerConfig());
  });

  app.use('/api', createFirebaseAuthMiddleware());

  app.get('/api/state', (_req: Request, res: Response) => {
    res.json(engine.getState());
  });

  app.get('/api/stream', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    sseClients.add(res);
    res.write(`data: ${JSON.stringify(engine.getState())}\n\n`);

    const keepAlive = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 15_000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  app.post('/api/control', (req: Request, res: Response) => {
    const { action, speed } = req.body as {
      action?: 'play' | 'pause' | 'step' | 'speed' | 'reset';
      speed?: 1 | 2 | 4;
    };

    if (action === 'play') engine.setRunning(true);
    else if (action === 'pause') engine.setRunning(false);
    else if (action === 'step') engine.step();
    else if (action === 'speed' && (speed === 1 || speed === 2 || speed === 4)) engine.setSpeed(speed);
    else if (action === 'reset') engine.loadScenario(engine.getState().scenarioId);
    else return res.status(400).json({ error: 'Invalid control action' });

    broadcastState();
    return res.json(engine.getState());
  });

  app.post('/api/scenarios/:id', (req: Request, res: Response) => {
    const id = req.params.id as ScenarioPresetId;
    if (!SCENARIOS[id]) {
      return res.status(404).json({ error: `Unknown scenario: ${id}` });
    }
    const state = engine.loadScenario(id);
    broadcastState();
    return res.json(state);
  });

  app.post('/api/hazards', (req: Request, res: Response) => {
    const { name, type, x, y, radius, severity, windKnots } = req.body as {
      name?: string;
      type?: HazardType;
      x?: number;
      y?: number;
      radius?: number;
      severity?: number;
      windKnots?: number;
    };
    if (!type || typeof x !== 'number' || typeof y !== 'number') {
      return res.status(400).json({ error: 'type, x, and y are required' });
    }
    const hazard = engine.addHazard({ name, type, x, y, radius, severity, windKnots });
    broadcastState();
    return res.status(201).json({ hazard, state: engine.getState() });
  });

  app.delete('/api/hazards/:id', (req: Request, res: Response) => {
    const ok = engine.removeHazard(String(req.params.id));
    if (!ok) return res.status(404).json({ error: 'Hazard not found' });
    broadcastState();
    return res.json(engine.getState());
  });

  app.post('/api/edges/:id/toggle', (req: Request, res: Response) => {
    const edge = engine.toggleEdgeBlock(String(req.params.id));
    if (!edge) return res.status(404).json({ error: 'Edge not found' });
    broadcastState();
    return res.json({ edge, state: engine.getState() });
  });

  app.post('/api/orders', (req: Request, res: Response) => {
    const { demandZoneId, category, quantity, priority, notes } = req.body as {
      demandZoneId?: string;
      category?: SupplyCategory;
      quantity?: number;
      priority?: PriorityLevel;
      notes?: string;
    };
    if (!demandZoneId || !category) {
      return res.status(400).json({ error: 'demandZoneId and category are required' });
    }
    const order = engine.injectOrder({ demandZoneId, category, quantity, priority, notes });
    if (!order) return res.status(404).json({ error: 'Demand zone not found' });
    broadcastState();
    return res.status(201).json({ order, state: engine.getState() });
  });

  app.post('/api/command', (req: Request, res: Response) => {
    const { command } = req.body as { command?: string };
    if (typeof command !== 'string') {
      return res.status(400).json({ error: 'command string is required' });
    }
    const opLabel = req.operator?.email || req.operator?.name || undefined;
    const result = engine.executeOperatorCommand(command, opLabel);
    broadcastState();
    return res.json(result);
  });

  return { app, engine, broadcastState };
}

async function startServer() {
  const { app, engine, broadcastState } = createApp();
  const port = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      root: rootDir,
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(rootDir, 'dist/client');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  let lastStepAt = Date.now();
  const timer = setInterval(() => {
    const state = engine.getState();
    if (!state.running) return;
    const intervalMs = 1100 / state.speedMultiplier;
    const now = Date.now();
    if (now - lastStepAt >= intervalMs) {
      lastStepAt = now;
      engine.step();
      broadcastState();
    }
  }, 150);

  const server = app.listen(port, () => {
    console.log(`[AEGIS-SWARM] Command server running on http://localhost:${port}`);
  });

  process.on('SIGINT', () => {
    clearInterval(timer);
    server.close();
    process.exit(0);
  });
}

// Only start HTTP listener when executed directly (not when imported by Vitest)
const isTestEnv = process.env.VITEST === 'true' || process.env.NODE_ENV === 'test';
if (!isTestEnv) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
