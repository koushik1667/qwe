import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Server } from 'node:http';
import { createApp } from '../src/server/index.js';

describe('AEGIS-SWARM Express API', () => {
  let server: Server;
  let baseUrl = '';

  beforeAll(async () => {
    const { app } = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('serves health, state, controls, scenarios, hazards, orders, and ops commands', async () => {
    const health = await fetch(`${baseUrl}/api/health`).then((r) => r.json());
    expect(health.ok).toBe(true);

    const state = await fetch(`${baseUrl}/api/state`).then((r) => r.json());
    expect(state.agents).toHaveLength(5);
    expect(state.vehicles).toHaveLength(6);

    const stepped = await fetch(`${baseUrl}/api/control`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'step' }),
    }).then((r) => r.json());
    expect(stepped.tick).toBe(1);

    const switched = await fetch(`${baseUrl}/api/scenarios/flash_flood_surge`, {
      method: 'POST',
    }).then((r) => r.json());
    expect(switched.scenarioId).toBe('flash_flood_surge');

    const hazRes = await fetch(`${baseUrl}/api/hazards`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'STORM_CELL', x: 500, y: 200 }),
    });
    expect(hazRes.status).toBe(201);
    const hazData = await hazRes.json();
    expect(hazData.hazard.type).toBe('STORM_CELL');

    const ordRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ demandZoneId: 'DEM-HOSP', category: 'medical', quantity: 40, priority: 'CRITICAL' }),
    });
    expect(ordRes.status).toBe(201);

    const cmdData = await fetch(`${baseUrl}/api/command`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ command: 'sitrep' }),
    }).then((r) => r.json());
    expect(cmdData.reply).toContain('SITREP');
  });
});
