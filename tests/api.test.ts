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

  it('serves health, state, controls, scenarios, hazards, edges, orders, and ops commands', async () => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    expect(healthRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(healthRes.headers.get('x-frame-options')).toBe('DENY');
    expect(healthRes.headers.get('content-security-policy')).toContain("object-src 'none'");
    expect(healthRes.headers.get('cross-origin-opener-policy')).toBe('same-origin-allow-popups');
    expect(healthRes.headers.get('cache-control')).toBe('no-store');
    const health = await healthRes.json();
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

    const delRes = await fetch(`${baseUrl}/api/hazards/${hazData.hazard.id}`, {
      method: 'DELETE',
    });
    expect(delRes.status).toBe(200);

    const edgeRes = await fetch(`${baseUrl}/api/edges/E-03/toggle`, { method: 'POST' });
    expect(edgeRes.status).toBe(200);
    const edgeData = await edgeRes.json();
    expect(edgeData.edge.manualBlocked).toBe(true);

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

  it('rejects malformed, out-of-range, and unknown inputs with strict 400/404 status codes', async () => {
    const badCtrl = await fetch(`${baseUrl}/api/control`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'invalid_action' }),
    });
    expect(badCtrl.status).toBe(400);

    const protoScenario = await fetch(`${baseUrl}/api/scenarios/toString`, { method: 'POST' });
    expect(protoScenario.status).toBe(404);

    const badHazType = await fetch(`${baseUrl}/api/hazards`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'METEOR', x: 100, y: 100 }),
    });
    expect(badHazType.status).toBe(400);

    const badHazCoords = await fetch(`${baseUrl}/api/hazards`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'FLOOD', x: 9999, y: -50 }),
    });
    expect(badHazCoords.status).toBe(400);

    const missingHaz = await fetch(`${baseUrl}/api/hazards/HAZ-DOES-NOT-EXIST`, {
      method: 'DELETE',
    });
    expect(missingHaz.status).toBe(404);

    const badOrder = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ demandZoneId: 'DEM-HOSP', category: 'uranium' }),
    });
    expect(badOrder.status).toBe(400);

    const longCmd = await fetch(`${baseUrl}/api/command`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ command: 'x'.repeat(501) }),
    });
    expect(longCmd.status).toBe(400);

    const malformedJson = await fetch(`${baseUrl}/api/control`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{not-valid-json',
    });
    expect(malformedJson.status).toBe(400);
    const malformedBody = await malformedJson.json();
    expect(malformedBody.error).toBe('Malformed request payload');

    const badId = await fetch(`${baseUrl}/api/edges/bad$id!/toggle`, { method: 'POST' });
    expect(badId.status).toBe(400);

    const evilOriginRes = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://evil.example.com' },
    });
    expect(evilOriginRes.headers.get('access-control-allow-origin')).toBeNull();
  });
});
