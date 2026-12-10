import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createFirebaseAuthMiddleware,
  getFirebaseServerConfig,
  verifyFirebaseTokenWithCerts,
  verifyGoogleOAuthTokenWithJwks,
} from '../src/server/firebaseAuth.js';
import { parseFirebaseConfigSnippet } from '../src/client/lib/firebase.js';
import { decodeGoogleCredential, sanitizeHttpsUrl } from '../src/client/lib/googleAuth.js';

function signJwt(
  payload: Record<string, unknown>,
  privateKeyPem: string,
  kid = 'test-kid-1',
  alg = 'RS256',
): string {
  const b64u = (obj: unknown) =>
    Buffer.from(JSON.stringify(obj))
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');

  const headerB64 = b64u({ alg, typ: 'JWT', kid });
  const payloadB64 = b64u(payload);
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${headerB64}.${payloadB64}`);
  signer.end();
  const sig = signer
    .sign(privateKeyPem)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');

  return `${headerB64}.${payloadB64}.${sig}`;
}

describe('Firebase Auth & Config Integration', () => {
  const savedEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...savedEnv };
  });

  it('parses JS firebaseConfig snippets pasted from Firebase Console', () => {
    const snippet = `
      const firebaseConfig = {
        apiKey: "AIzaSyExampleKey123",
        authDomain: "aegis-swarm-dev.firebaseapp.com",
        projectId: "aegis-swarm-dev",
        storageBucket: "aegis-swarm-dev.firebasestorage.app",
        messagingSenderId: "1234567890",
        appId: "1:1234567890:web:abcdef123456"
      };
    `;
    const parsed = parseFirebaseConfigSnippet(snippet);
    expect(parsed).toEqual({
      apiKey: 'AIzaSyExampleKey123',
      authDomain: 'aegis-swarm-dev.firebaseapp.com',
      projectId: 'aegis-swarm-dev',
      storageBucket: 'aegis-swarm-dev.firebasestorage.app',
      messagingSenderId: '1234567890',
      appId: '1:1234567890:web:abcdef123456',
    });

    expect(parseFirebaseConfigSnippet('invalid config')).toBeNull();
  });

  it('verifies valid RS256 Firebase ID tokens and rejects expired, future, or tampered tokens', () => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });

    const now = 1_800_000_000;
    const projectId = 'aegis-swarm-prod';
    const certs = { 'test-kid-1': publicKey };

    const validToken = signJwt(
      {
        iss: `https://securetoken.google.com/${projectId}`,
        aud: projectId,
        sub: 'google-uid-42',
        email: 'commander@aegis.org',
        name: 'Cmdr. Nova',
        iat: now - 60,
        exp: now + 3600,
        firebase: { sign_in_provider: 'google.com' },
      },
      privateKey,
    );

    const verified = verifyFirebaseTokenWithCerts(validToken, projectId, certs, now);
    expect(verified).toMatchObject({
      uid: 'google-uid-42',
      email: 'commander@aegis.org',
      name: 'Cmdr. Nova',
      provider: 'google.com',
      mode: 'firebase',
    });

    const expiredToken = signJwt(
      {
        iss: `https://securetoken.google.com/${projectId}`,
        aud: projectId,
        sub: 'google-uid-42',
        iat: now - 7200,
        exp: now - 10,
      },
      privateKey,
    );
    expect(() => verifyFirebaseTokenWithCerts(expiredToken, projectId, certs, now)).toThrow(
      /expired/i,
    );

    const wrongAudToken = signJwt(
      {
        iss: `https://securetoken.google.com/${projectId}`,
        aud: 'other-project',
        sub: 'google-uid-42',
        iat: now - 60,
        exp: now + 3600,
      },
      privateKey,
    );
    expect(() => verifyFirebaseTokenWithCerts(wrongAudToken, projectId, certs, now)).toThrow(
      /audience/i,
    );

    const futureIatToken = signJwt(
      {
        iss: `https://securetoken.google.com/${projectId}`,
        aud: projectId,
        sub: 'google-uid-42',
        iat: now + 900,
        exp: now + 3600,
      },
      privateKey,
    );
    expect(() => verifyFirebaseTokenWithCerts(futureIatToken, projectId, certs, now)).toThrow(
      /future/i,
    );

    const wrongAlgToken = signJwt(
      { iss: `https://securetoken.google.com/${projectId}`, aud: projectId, sub: 'u', iat: now, exp: now + 60 },
      privateKey,
      'test-kid-1',
      'HS256',
    );
    expect(() => verifyFirebaseTokenWithCerts(wrongAlgToken, projectId, certs, now)).toThrow(
      /algorithm/i,
    );
  });

  it('verifies valid RS256 Google OAuth ID tokens with JWK public keys and rejects bad claims', () => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
    });
    const jwk = publicKey.export({ format: 'jwk' }) as JsonWebKey;
    const jwks = [{ ...jwk, kid: 'google-jwk-1' }];
    const clientId = '183906527257-u08dvvs1uo19ul1tbrc9mqfmlmpaerdf.apps.googleusercontent.com';
    const now = 1_800_000_000;

    const token = signJwt(
      {
        iss: 'https://accounts.google.com',
        aud: clientId,
        sub: 'google-sub-99',
        email: 'ops@gmail.com',
        name: 'Ops Lead',
        iat: now - 30,
        exp: now + 3600,
      },
      privateKey.export({ format: 'pem', type: 'pkcs8' }).toString(),
      'google-jwk-1',
    );

    const verified = verifyGoogleOAuthTokenWithJwks(token, clientId, jwks, now);
    expect(verified).toMatchObject({
      uid: 'google-sub-99',
      email: 'ops@gmail.com',
      name: 'Ops Lead',
      mode: 'google-oauth',
    });

    expect(() =>
      verifyGoogleOAuthTokenWithJwks(token, 'wrong-client.apps.googleusercontent.com', jwks, now),
    ).toThrow(/client id/i);

    const badIssToken = signJwt(
      { iss: 'https://evil.example.com', aud: clientId, sub: 'u', iat: now - 10, exp: now + 600 },
      privateKey.export({ format: 'pem', type: 'pkcs8' }).toString(),
      'google-jwk-1',
    );
    expect(() => verifyGoogleOAuthTokenWithJwks(badIssToken, clientId, jwks, now)).toThrow(/issuer/i);
  });

  it('decodes UTF-8 Google OAuth JWT credentials on client and rejects expired tokens', () => {
    const futureExp = Math.floor(Date.now() / 1000) + 3600;
    const b64u = (obj: unknown) =>
      Buffer.from(JSON.stringify(obj))
        .toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/g, '');

    const utf8Jwt = `${b64u({ alg: 'RS256' })}.${b64u({
      sub: 'sub-utf8',
      name: 'Cmdr. Renée Müller',
      email: 'renee@aegis.org',
      exp: futureExp,
    })}.sig`;

    const decoded = decodeGoogleCredential(utf8Jwt);
    expect(decoded?.name).toBe('Cmdr. Renée Müller');

    expect(sanitizeHttpsUrl('https://lh3.googleusercontent.com/a/photo')).toBe(
      'https://lh3.googleusercontent.com/a/photo',
    );
    expect(sanitizeHttpsUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeHttpsUrl('http://insecure.example.com/p.png')).toBeNull();

    const expiredJwt = `${b64u({ alg: 'RS256' })}.${b64u({
      sub: 'sub-exp',
      exp: 1000,
    })}.sig`;
    expect(decodeGoogleCredential(expiredJwt)).toBeNull();
  });

  it('enforces REQUIRE_FIREBASE_AUTH in Express middleware and rejects malformed Authorization headers', async () => {
    process.env.VITE_GOOGLE_CLIENT_ID = 'client-123.apps.googleusercontent.com';
    process.env.REQUIRE_FIREBASE_AUTH = 'true';
    expect(getFirebaseServerConfig().requireAuth).toBe(true);

    const middleware = createFirebaseAuthMiddleware();
    let statusCode = 200;
    let jsonBody: unknown = null;
    const res = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(body: unknown) {
        jsonBody = body;
        return this;
      },
    } as unknown as Response;

    let nextCalled = false;
    await middleware({ headers: {} } as Request, res, () => {
      nextCalled = true;
    });
    expect(nextCalled).toBe(false);
    expect(statusCode).toBe(401);
    expect(jsonBody).toMatchObject({ error: expect.stringMatching(/authentication required/i) });

    // Even when REQUIRE_FIREBASE_AUTH=false, malformed Authorization headers must be rejected
    process.env.REQUIRE_FIREBASE_AUTH = 'false';
    let badAuthStatus = 200;
    const badRes = {
      status(code: number) {
        badAuthStatus = code;
        return this;
      },
      json() {
        return this;
      },
    } as unknown as Response;
    await middleware({ headers: { authorization: 'Basic dXNlcjpwYXNz' } } as Request, badRes, () => {});
    expect(badAuthStatus).toBe(401);

    // Demo mode allowed when REQUIRE_FIREBASE_AUTH=false, sanitizing control chars
    const demoReq = { headers: { 'x-operator-name': 'Local\nCommander\x00' } } as unknown as Request;
    let demoNext = false;
    await middleware(demoReq, res, () => {
      demoNext = true;
    });
    expect(demoNext).toBe(true);
    expect(demoReq.operator?.name).toBe('Local Commander');
    expect(demoReq.operator?.mode).toBe('demo');
  });
});
