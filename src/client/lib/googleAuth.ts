export interface GoogleOAuthSession {
  idToken: string;
  uid: string;
  name: string;
  email: string | null;
  picture: string | null;
  exp: number;
}

interface GoogleIdInitializeConfig {
  client_id: string;
  callback: (response: { credential?: string }) => void;
  auto_select?: boolean;
}

interface GoogleRenderButtonOptions {
  type?: 'standard' | 'icon';
  theme?: 'outline' | 'filled_blue' | 'filled_black';
  size?: 'large' | 'medium' | 'small';
  text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
  shape?: 'rectangular' | 'pill' | 'circle' | 'square';
  width?: number;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (cfg: GoogleIdInitializeConfig) => void;
          renderButton: (el: HTMLElement, options: GoogleRenderButtonOptions) => void;
          disableAutoSelect: () => void;
        };
      };
    };
  }
}

const SESSION_KEY = 'aegis_swarm_google_oauth_v1';
let gsiLoadPromise: Promise<void> | null = null;

export function getEnvGoogleClientId(): string | null {
  const id = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  return id && id.trim() ? id.trim() : null;
}

export function loadGoogleGsiScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.google?.accounts?.id) return Promise.resolve();
  if (gsiLoadPromise) return gsiLoadPromise;

  gsiLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Sign-In script')), {
        once: true,
      });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Google Sign-In script'));
    document.head.appendChild(script);
  });

  return gsiLoadPromise;
}

export function sanitizeHttpsUrl(url: unknown): string | null {
  if (typeof url !== 'string' || !url.trim()) return null;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function decodeGoogleCredential(idToken: string): GoogleOAuthSession | null {
  try {
    const parts = idToken.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = base64.length % 4 === 0 ? '' : '='.repeat(4 - (base64.length % 4));
    const binary = atob(base64 + pad);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const json = new TextDecoder().decode(bytes);
    const payload = JSON.parse(json) as {
      sub?: unknown;
      name?: unknown;
      email?: unknown;
      picture?: unknown;
      exp?: unknown;
    };
    if (typeof payload.sub !== 'string' || !payload.sub) return null;
    if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) return null;
    if (payload.exp <= Math.floor(Date.now() / 1000)) return null;

    const email = typeof payload.email === 'string' ? payload.email : null;
    const name =
      typeof payload.name === 'string' && payload.name.trim()
        ? payload.name.trim()
        : email || 'Google Operator';
    const picture = sanitizeHttpsUrl(payload.picture);

    return {
      idToken,
      uid: payload.sub,
      name,
      email,
      picture,
      exp: payload.exp,
    };
  } catch {
    return null;
  }
}

export function getSavedGoogleOAuthSession(): GoogleOAuthSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Record<keyof GoogleOAuthSession, unknown>>;
    if (
      typeof parsed.idToken !== 'string' ||
      !parsed.idToken ||
      typeof parsed.uid !== 'string' ||
      !parsed.uid ||
      typeof parsed.name !== 'string' ||
      !parsed.name ||
      typeof parsed.exp !== 'number' ||
      !Number.isFinite(parsed.exp) ||
      parsed.exp <= Math.floor(Date.now() / 1000)
    ) {
      sessionStorage.removeItem(SESSION_KEY);
      return null;
    }
    return {
      idToken: parsed.idToken,
      uid: parsed.uid,
      name: parsed.name,
      email: typeof parsed.email === 'string' ? parsed.email : null,
      picture: sanitizeHttpsUrl(parsed.picture),
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function saveGoogleOAuthSession(session: GoogleOAuthSession): void {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearGoogleOAuthSession(): void {
  sessionStorage.removeItem(SESSION_KEY);
  try {
    window.google?.accounts?.id?.disableAutoSelect();
  } catch {
    // ignore
  }
}
