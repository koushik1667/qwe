import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export interface VerifiedOperator {
  uid: string;
  email: string | null;
  name: string | null;
  picture: string | null;
  provider: string | null;
  mode: 'firebase' | 'demo';
}

declare global {
  namespace Express {
    interface Request {
      operator?: VerifiedOperator;
    }
  }
}

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: Record<string, string> = {};
let certsExpireAt = 0;

function base64UrlToBuffer(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64');
}

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < certsExpireAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }

  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase public certificates (${res.status})`);
  }
  const cacheControl = res.headers.get('cache-control') ?? '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;

  cachedCerts = (await res.json()) as Record<string, string>;
  certsExpireAt = now + maxAgeSec * 1000;
  return cachedCerts;
}

export function verifyFirebaseTokenWithCerts(
  idToken: string,
  projectId: string,
  certs: Record<string, string>,
  nowSec = Math.floor(Date.now() / 1000),
): VerifiedOperator {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Firebase ID token');
  }

  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(base64UrlToBuffer(headerB64).toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(base64UrlToBuffer(payloadB64).toString('utf8')) as {
    iss?: string;
    aud?: string;
    auth_time?: number;
    sub?: string;
    iat?: number;
    exp?: number;
    email?: string;
    name?: string;
    picture?: string;
    firebase?: { sign_in_provider?: string };
  };

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token algorithm or missing key ID');
  }

  const cert = certs[header.kid];
  if (!cert) {
    throw new Error('Unknown Firebase signing key ID');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const signature = base64UrlToBuffer(sigB64);
  if (!verifier.verify(cert, signature)) {
    throw new Error('Invalid Firebase token signature');
  }

  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Missing token subject');
  }
  if (payload.aud !== projectId) {
    throw new Error(`Token audience mismatch (expected ${projectId})`);
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Token issuer mismatch');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Firebase ID token expired');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Firebase ID token issued in the future');
  }

  return {
    uid: payload.sub,
    email: payload.email ?? null,
    name: payload.name ?? null,
    picture: payload.picture ?? null,
    provider: payload.firebase?.sign_in_provider ?? 'google.com',
    mode: 'firebase',
  };
}

export async function verifyFirebaseIdToken(
  idToken: string,
  projectId: string,
): Promise<VerifiedOperator> {
  const certs = await getGooglePublicCerts();
  return verifyFirebaseTokenWithCerts(idToken, projectId, certs);
}

export function getFirebaseServerConfig() {
  const projectId =
    process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || '';
  const apiKey = process.env.VITE_FIREBASE_API_KEY || '';
  const authDomain = process.env.VITE_FIREBASE_AUTH_DOMAIN || '';
  const storageBucket = process.env.VITE_FIREBASE_STORAGE_BUCKET || '';
  const messagingSenderId = process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '';
  const appId = process.env.VITE_FIREBASE_APP_ID || '';
  const configured = Boolean(apiKey && authDomain && projectId && appId);
  const requireAuth = process.env.REQUIRE_FIREBASE_AUTH === 'true' && configured;

  return {
    configured,
    requireAuth,
    clientConfig: configured
      ? {
          apiKey,
          authDomain,
          projectId,
          storageBucket,
          messagingSenderId,
          appId,
        }
      : null,
  };
}

export function createFirebaseAuthMiddleware() {
  return async (req: Request, res: Response, next: NextFunction) => {
    const cfg = getFirebaseServerConfig();
    const authHeader = req.headers.authorization;
    const demoUserHeader = req.headers['x-operator-name'];

    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      const projectId =
        cfg.clientConfig?.projectId || (req.headers['x-firebase-project-id'] as string | undefined) || '';

      if (token && projectId) {
        try {
          req.operator = await verifyFirebaseIdToken(token, projectId);
          return next();
        } catch (err) {
          return res.status(401).json({
            error: err instanceof Error ? err.message : 'Invalid Firebase authentication token',
          });
        }
      }
    }

    if (cfg.requireAuth) {
      return res.status(401).json({ error: 'Firebase Google authentication required' });
    }

    if (typeof demoUserHeader === 'string' && demoUserHeader.trim()) {
      req.operator = {
        uid: 'demo-operator',
        email: null,
        name: demoUserHeader.trim().slice(0, 64),
        picture: null,
        provider: 'local-demo',
        mode: 'demo',
      };
    }

    return next();
  };
}
