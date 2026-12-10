import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCENARIOS } from '../shared/mapData.js';
import {
  HAZARD_TYPES,
  PRIORITY_LEVELS,
  SUPPLY_CATEGORIES,
  type HazardType,
  type PriorityLevel,
  type ScenarioPresetId,
  type SupplyCategory,
} from '../shared/types.js';
import { createFirebaseAuthMiddleware, getFirebaseServerConfig } from './firebaseAuth.js';
import { SwarmEngine } from './swarmEngine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

try {
  process.loadEnvFile?.(path.join(rootDir, '.env'));
} catch {
  // .env is optional
}

function isFiniteInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function securityHeadersMiddleware(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
}

export function createApp() {
  const app = express();
  const engine = new SwarmEngine('baseline_flood');
  const sseClients = new Set<Response>();

  const allowedOrigins = process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean)
    : null;

  app.disable('x-powered-by');
  app.use(securityHeadersMiddleware);
  app.use(
    cors(
      allowedOrigins && allowedOrigins.length > 0
        ? { origin: allowedOrigins, credentials: false }
        : undefined,
    ),
  );
  app.use(express.json({ limit: '32kb' }));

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
    const body = (req.body ?? {}) as Record<string, unknown>;
    const action = body.action;
    const speed = body.speed;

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
    const rawId = String(req.params.id);
    if (!Object.hasOwn(SCENARIOS, rawId)) {
      return res.status(404).json({ error: `Unknown scenario: ${rawId}` });
    }
    const state = engine.loadScenario(rawId as ScenarioPresetId);
    broadcastState();
    return res.json(state);
  });

  app.post('/api/hazards', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const { name, type, x, y, radius, severity, windKnots } = body;

    if (typeof type !== 'string' || !HAZARD_TYPES.includes(type as HazardType)) {
      return res.status(400).json({ error: 'Valid hazard type is required' });
    }
    if (!isFiniteInRange(x, 0, 1000) || !isFiniteInRange(y, 0, 620)) {
      return res.status(400).json({ error: 'Finite coordinates x (0..1000) and y (0..620) are required' });
    }
    if (radius !== undefined && !isFiniteInRange(radius, 10, 250)) {
      return res.status(400).json({ error: 'radius must be between 10 and 250' });
    }
    if (severity !== undefined && !isFiniteInRange(severity, 0.1, 1)) {
      return res.status(400).json({ error: 'severity must be between 0.1 and 1.0' });
    }
    if (windKnots !== undefined && !isFiniteInRange(windKnots, 0, 200)) {
      return res.status(400).json({ error: 'windKnots must be between 0 and 200' });
    }

    const safeName = typeof name === 'string' ? name.trim().slice(0, 80) : undefined;
    const hazard = engine.addHazard({
      name: safeName || undefined,
      type: type as HazardType,
      x,
      y,
      radius: radius as number | undefined,
      severity: severity as number | undefined,
      windKnots: windKnots as number | undefined,
    });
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
    const body = (req.body ?? {}) as Record<string, unknown>;
    const { demandZoneId, category, quantity, priority, notes } = body;

    if (typeof demandZoneId !== 'string' || !demandZoneId.trim()) {
      return res.status(400).json({ error: 'demandZoneId is required' });
    }
    if (typeof category !== 'string' || !SUPPLY_CATEGORIES.includes(category as SupplyCategory)) {
      return res.status(400).json({ error: 'Valid supply category is required' });
    }
    if (quantity !== undefined && !isFiniteInRange(quantity, 1, 500)) {
      return res.status(400).json({ error: 'quantity must be between 1 and 500' });
    }
    if (priority !== undefined && (typeof priority !== 'string' || !PRIORITY_LEVELS.includes(priority as PriorityLevel))) {
      return res.status(400).json({ error: 'Invalid priority level' });
    }

    const order = engine.injectOrder({
      demandZoneId: demandZoneId.trim(),
      category: category as SupplyCategory,
      quantity: quantity as number | undefined,
      priority: priority as PriorityLevel | undefined,
      notes: typeof notes === 'string' ? notes.trim().slice(0, 160) : undefined,
    });
    if (!order) return res.status(404).json({ error: 'Demand zone not found' });
    broadcastState();
    return res.status(201).json({ order, state: engine.getState() });
  });

  app.post('/api/command', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    if (typeof body.command !== 'string') {
      return res.status(400).json({ error: 'command string is required' });
    }
    if (body.command.length > 500) {
      return res.status(400).json({ error: 'command exceeds 500 character limit' });
    }
    const opLabel = req.operator?.email || req.operator?.name || undefined;
    const result = engine.executeOperatorCommand(body.command, opLabel);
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
