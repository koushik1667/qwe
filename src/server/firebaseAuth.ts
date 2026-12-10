import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export interface VerifiedOperator {
  uid: string;
  email: string | null;
  name: string | null;
  picture: string | null;
  provider: string | null;
  mode: 'firebase' | 'google-oauth' | 'demo';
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
const GOOGLE_OAUTH_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';

export type GoogleJwk = JsonWebKey & { kid: string };

let cachedCerts: Record<string, string> = {};
let certsExpireAt = 0;
let cachedOAuthJwks: GoogleJwk[] = [];
let oauthJwksExpireAt = 0;

function base64UrlToBuffer(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64');
}

interface JwtHeader {
  alg?: string;
  typ?: string;
  kid?: string;
  crit?: unknown;
}

interface JwtPayload {
  iss?: string;
  aud?: string;
  auth_time?: number;
  sub?: string;
  iat?: number;
  exp?: number;
  nbf?: number;
  email?: string;
  name?: string;
  picture?: string;
  firebase?: { sign_in_provider?: string };
}

function parseMaxAgeSeconds(cacheControl: string | null): number {
  const match = (cacheControl ?? '').match(/max-age=(\d+)/);
  const parsed = match ? Number(match[1]) : 3600;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 3600;
}

async function fetchJsonWithTimeout<T>(url: string, label: string): Promise<{ data: T; maxAgeSec: number }> {
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${label} (${res.status})`);
  }
  const contentType = res.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    throw new Error(`Unexpected content-type for ${label}`);
  }
  const maxAgeSec = parseMaxAgeSeconds(res.headers.get('cache-control'));
  const data = (await res.json()) as T;
  return { data, maxAgeSec };
}

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < certsExpireAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const { data, maxAgeSec } = await fetchJsonWithTimeout<Record<string, string>>(
    GOOGLE_CERTS_URL,
    'Firebase public certificates',
  );
  cachedCerts = data;
  certsExpireAt = now + maxAgeSec * 1000;
  return cachedCerts;
}

function parseAndVerifyRs256Jwt(
  idToken: string,
  label: string,
  resolveKey: (kid: string) => crypto.KeyLike | string | undefined,
  nowSec: number,
): JwtPayload {
  const parts = idToken.split('.');
  if (parts.length !== 3 || parts.some((p) => p.length === 0)) {
    throw new Error(`Malformed ${label} ID token`);
  }

  const [headerB64, payloadB64, sigB64] = parts;
  let header: JwtHeader;
  let payload: JwtPayload;
  try {
    header = JSON.parse(base64UrlToBuffer(headerB64).toString('utf8')) as JwtHeader;
    payload = JSON.parse(base64UrlToBuffer(payloadB64).toString('utf8')) as JwtPayload;
  } catch {
    throw new Error(`Malformed ${label} ID token payload`);
  }

  if (
    header.alg !== 'RS256' ||
    (header.typ !== undefined && header.typ !== 'JWT') ||
    typeof header.kid !== 'string' ||
    !header.kid ||
    header.crit !== undefined
  ) {
    throw new Error(`Unsupported ${label} token algorithm or missing key ID`);
  }

  const key = resolveKey(header.kid);
  if (!key) {
    throw new Error(`Unknown ${label} signing key ID`);
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  if (!verifier.verify(key, base64UrlToBuffer(sigB64))) {
    throw new Error(`Invalid ${label} token signature`);
  }

  if (typeof payload.sub !== 'string' || payload.sub.trim().length === 0) {
    throw new Error(`Missing ${label} token subject`);
  }
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || payload.exp <= nowSec) {
    throw new Error(`${label} ID token expired`);
  }
  if (typeof payload.iat !== 'number' || !Number.isFinite(payload.iat) || payload.iat > nowSec + 300) {
    throw new Error(`${label} ID token issued in the future`);
  }
  if (typeof payload.nbf === 'number' && payload.nbf > nowSec + 300) {
    throw new Error(`${label} ID token not yet valid`);
  }

  return payload;
}

/**
 * Verifies a Firebase RS256 ID token against X.509 PEM certificates.
 */
export function verifyFirebaseTokenWithCerts(
  idToken: string,
  projectId: string,
  certs: Record<string, string>,
  nowSec = Math.floor(Date.now() / 1000),
): VerifiedOperator {
  const payload = parseAndVerifyRs256Jwt(idToken, 'Firebase', (kid) => certs[kid], nowSec);

  if (payload.aud !== projectId) {
    throw new Error(`Token audience mismatch (expected ${projectId})`);
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Token issuer mismatch');
  }

  return {
    uid: payload.sub!,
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

async function getGoogleOAuthJwks(): Promise<GoogleJwk[]> {
  const now = Date.now();
  if (now < oauthJwksExpireAt && cachedOAuthJwks.length > 0) {
    return cachedOAuthJwks;
  }
  const { data, maxAgeSec } = await fetchJsonWithTimeout<{ keys?: GoogleJwk[] }>(
    GOOGLE_OAUTH_JWKS_URL,
    'Google OAuth JWKS',
  );
  cachedOAuthJwks = data.keys ?? [];
  oauthJwksExpireAt = now + maxAgeSec * 1000;
  return cachedOAuthJwks;
}

/**
 * Verifies a Google Identity Services RS256 ID token against Google OAuth JWKs.
 */
export function verifyGoogleOAuthTokenWithJwks(
  idToken: string,
  clientId: string,
  jwks: GoogleJwk[],
  nowSec = Math.floor(Date.now() / 1000),
): VerifiedOperator {
  const payload = parseAndVerifyRs256Jwt(
    idToken,
    'Google OAuth',
    (kid) => {
      const jwk = jwks.find((k) => k.kid === kid);
      return jwk ? crypto.createPublicKey({ key: jwk, format: 'jwk' }) : undefined;
    },
    nowSec,
  );

  if (payload.aud !== clientId) {
    throw new Error('Google token client ID mismatch');
  }
  if (payload.iss !== 'https://accounts.google.com' && payload.iss !== 'accounts.google.com') {
    throw new Error('Google token issuer mismatch');
  }

  return {
    uid: payload.sub!,
    email: payload.email ?? null,
    name: payload.name ?? null,
    picture: payload.picture ?? null,
    provider: 'google-oauth',
    mode: 'google-oauth',
  };
}

export async function verifyGoogleOAuthIdToken(
  idToken: string,
  clientId: string,
): Promise<VerifiedOperator> {
  const jwks = await getGoogleOAuthJwks();
  return verifyGoogleOAuthTokenWithJwks(idToken, clientId, jwks);
}

export function getFirebaseServerConfig() {
  const projectId =
    process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || '';
  const apiKey = process.env.VITE_FIREBASE_API_KEY || '';
  const authDomain = process.env.VITE_FIREBASE_AUTH_DOMAIN || '';
  const storageBucket = process.env.VITE_FIREBASE_STORAGE_BUCKET || '';
  const messagingSenderId = process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '';
  const appId = process.env.VITE_FIREBASE_APP_ID || '';
  const measurementId = process.env.VITE_FIREBASE_MEASUREMENT_ID || '';
  const googleClientId = process.env.VITE_GOOGLE_CLIENT_ID || '';
  const configured = Boolean(apiKey && authDomain && projectId && appId);
  const requireAuth = process.env.REQUIRE_FIREBASE_AUTH === 'true' && (configured || Boolean(googleClientId));

  return {
    configured,
    googleClientId: googleClientId || null,
    requireAuth,
    clientConfig: configured
      ? {
          apiKey,
          authDomain,
          projectId,
          storageBucket,
          messagingSenderId,
          appId,
          measurementId,
        }
      : null,
  };
}

export function createFirebaseAuthMiddleware() {
  return async (req: Request, res: Response, next: NextFunction) => {
    const cfg = getFirebaseServerConfig();
    const authHeader = req.headers.authorization;
    const authProvider = req.headers['x-auth-provider'];
    const demoUserHeader = req.headers['x-operator-name'];

    if (authHeader !== undefined) {
      if (!authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Malformed Authorization header' });
      }
      const token = authHeader.slice(7).trim();
      if (!token) {
        return res.status(401).json({ error: 'Missing bearer token' });
      }
      const projectId =
        cfg.clientConfig?.projectId ||
        (!cfg.requireAuth && typeof req.headers['x-firebase-project-id'] === 'string'
          ? req.headers['x-firebase-project-id'].trim()
          : '');

      if (authProvider === 'google-oauth') {
        if (!cfg.googleClientId) {
          return res.status(401).json({ error: 'Google OAuth client ID is not configured on server' });
        }
        try {
          req.operator = await verifyGoogleOAuthIdToken(token, cfg.googleClientId);
          return next();
        } catch (err) {
          return res.status(401).json({
            error: err instanceof Error ? err.message : 'Invalid Google OAuth token',
          });
        }
      }

      if (projectId) {
        try {
          req.operator = await verifyFirebaseIdToken(token, projectId);
          return next();
        } catch (err) {
          return res.status(401).json({
            error: err instanceof Error ? err.message : 'Invalid Firebase authentication token',
          });
        }
      }

      return res.status(401).json({ error: 'Unable to verify authentication token' });
    }

    if (cfg.requireAuth) {
      return res.status(401).json({ error: 'Firebase Google authentication required' });
    }

    if (typeof demoUserHeader === 'string') {
      const sanitizedName = demoUserHeader.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 64);
      if (sanitizedName) {
        req.operator = {
          uid: 'demo-operator',
          email: null,
          name: sanitizedName,
          picture: null,
          provider: 'local-demo',
          mode: 'demo',
        };
      }
    }

    return next();
  };
}
