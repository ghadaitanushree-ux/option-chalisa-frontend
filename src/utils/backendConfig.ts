export const UPSTOX_TOKEN_STORAGE_KEY = 'upstox_access_token';

const FALLBACK_LOCAL_BACKEND_URL = 'https://option-chalisa-backend.onrender.com';

export function getDefaultBackendRestUrl(): string {
  const raw =
    (typeof import.meta !== 'undefined' &&
      (import.meta as { env?: Record<string, string | undefined> }).env
        ?.VITE_API_URL) ||
    FALLBACK_LOCAL_BACKEND_URL;
  const trimmed = raw.trim().replace(/\/+$/, '');
  return trimmed || FALLBACK_LOCAL_BACKEND_URL;
}

export function normalizeRestBaseUrl(restUrl?: string): string {
  const trimmed = (restUrl || '').trim().replace(/\/+$/, '');
  return trimmed || getDefaultBackendRestUrl();
}

export function deriveWsBaseUrl(restOrWsUrl?: string): string {
  const raw = (restOrWsUrl || '').trim();
  const base = raw || getDefaultBackendRestUrl();
  try {
    const parsed = new URL(base);
    if (parsed.protocol === 'https:') {
      parsed.protocol = 'wss:';
    } else if (parsed.protocol === 'http:') {
      parsed.protocol = 'ws:';
    }
    parsed.pathname = '';
    parsed.search = '';
    parsed.hash = '';
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return base
      .replace(/^https:\/\//i, 'wss://')
      .replace(/^http:\/\//i, 'ws://')
      .replace(/\/+$/, '');
  }
}

export function deriveOptionChainWsUrl(restOrWsUrl?: string): string {
  return `${deriveWsBaseUrl(restOrWsUrl)}/ws/option-chain`;
}

export function deriveOiAlertsWsUrl(restOrWsUrl?: string): string {
  const raw = (restOrWsUrl || '').trim();
  if (!raw) {
    return `${deriveWsBaseUrl(getDefaultBackendRestUrl())}/ws/oi-alerts`;
  }
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:') {
      parsed.protocol = 'wss:';
    } else if (parsed.protocol === 'http:') {
      parsed.protocol = 'ws:';
    }
    parsed.pathname = '/ws/oi-alerts';
    parsed.search = '';
    parsed.hash = '';
    return parsed.toString();
  } catch {
    return `${deriveWsBaseUrl(raw)}/ws/oi-alerts`;
  }
}

export function getStoredUpstoxToken(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (window.localStorage.getItem(UPSTOX_TOKEN_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function setStoredUpstoxToken(token: string): void {
  if (typeof window === 'undefined') return;
  const clean = token.trim();
  try {
    if (clean) {
      window.localStorage.setItem(UPSTOX_TOKEN_STORAGE_KEY, clean);
    } else {
      window.localStorage.removeItem(UPSTOX_TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage quota / privacy errors
  }
}

export function clearStoredUpstoxToken(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(UPSTOX_TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function consumeUpstoxTokenFromHash(): {
  token: string | null;
  authError: string | null;
} {
  if (typeof window === 'undefined') {
    return { token: null, authError: null };
  }
  const rawHash = window.location.hash || '';
  if (!rawHash || rawHash.length <= 1) {
    return { token: null, authError: null };
  }

  const hashBody = rawHash.startsWith('#') ? rawHash.slice(1) : rawHash;
  const params = new URLSearchParams(hashBody);
  const hashToken = (params.get('upstox_token') || '').trim();
  const hashError = (params.get('upstox_auth_error') || '').trim();

  if (!hashToken && !hashError) {
    return { token: null, authError: null };
  }

  if (hashToken) {
    setStoredUpstoxToken(hashToken);
  }

  try {
    const cleanUrl = `${window.location.pathname}${window.location.search}`;
    window.history.replaceState(null, '', cleanUrl || '/');
  } catch {
    // fallback if replaceState fails
    try {
      window.location.hash = '';
    } catch {
      // ignore
    }
  }

  return {
    token: hashToken || null,
    authError: hashError || null,
  };
}

export function resolveActiveUpstoxToken(explicitToken?: string): string {
  const manual = (explicitToken || '').trim();
  if (manual) return manual;
  return getStoredUpstoxToken();
}

export function buildBackendHeaders(
  explicitToken?: string,
  extraHeaders?: Record<string, string>
): Record<string, string> {
  const headers: Record<string, string> = { ...(extraHeaders || {}) };
  const token = resolveActiveUpstoxToken(explicitToken);
  if (token) {
    headers['X-Upstox-Token'] = token;
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export async function requestUpstoxLoginUrl(
  restUrl?: string
): Promise<{ ok: boolean; authUrl?: string; error?: string }> {
  const cleanBase = normalizeRestBaseUrl(restUrl);
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(`${cleanBase}/api/auth/upstox/login`, {
      method: 'GET',
      headers: buildBackendHeaders(),
      signal: controller.signal,
    });
    window.clearTimeout(timer);

    if (!res.ok) {
      let detail = '';
      try {
        const errJson = (await res.json()) as Record<string, unknown>;
        detail = String(
          errJson.detail || errJson.error || errJson.message || ''
        ).trim();
      } catch {
        // ignore non-JSON body
      }
      return {
        ok: false,
        error:
          detail ||
          `Upstox OAuth login endpoint returned HTTP ${res.status} at ${cleanBase}.`,
      };
    }

    const json = (await res.json()) as Record<string, unknown>;
    const authUrl = String(
      json.auth_url || json.authUrl || json.url || ''
    ).trim();
    if (!authUrl || (!authUrl.startsWith('https://') && !authUrl.startsWith('http://'))) {
      return {
        ok: false,
        error: 'Backend returned an invalid Upstox authorization URL.',
      };
    }
    return { ok: true, authUrl };
  } catch (err) {
    window.clearTimeout(timer);
    return {
      ok: false,
      error:
        err instanceof DOMException && err.name === 'AbortError'
          ? `Timed out reaching ${cleanBase}/api/auth/upstox/login`
          : `Unable to reach backend at ${cleanBase} to start Upstox login.`,
    };
  }
}
