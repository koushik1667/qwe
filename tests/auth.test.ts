import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifyFirebaseTokenWithCerts } from '../src/server/firebaseAuth.js';
import { parseFirebaseConfigSnippet } from '../src/client/lib/firebase.js';

function signJwt(
  payload: Record<string, unknown>,
  privateKeyPem: string,
  kid = 'test-kid-1',
): string {
  const b64u = (obj: unknown) =>
    Buffer.from(JSON.stringify(obj))
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');

  const headerB64 = b64u({ alg: 'RS256', typ: 'JWT', kid });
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
  });

  it('verifies valid RS256 Firebase ID tokens and rejects expired or mismatched tokens', () => {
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
  });
});
