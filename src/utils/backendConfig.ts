import { FeedConfig, UserProfile } from '../types/options';

export const UPSTOX_TOKEN_STORAGE_KEY = 'upstox_access_token';
export const UPSTOX_SESSION_STORAGE_KEY = 'upstox_session_id';
export const USER_PROFILE_STORAGE_KEY = 'option_chalisa_user_profile';
export const FEED_CONFIG_STORAGE_KEY = 'option_chalisa_feed_config';
export const UPSTOX_LOGGED_OUT_STORAGE_KEY = 'option_chalisa_upstox_logged_out';
export const USER_FORCED_MOCK_STORAGE_KEY = 'option_chalisa_user_forced_mock';

export const DEFAULT_VPS_BACKEND_URL = 'http://148.113.20.129:20043';

export function isLocalHostRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const host = (window.location.hostname || '').toLowerCase();
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.local')
  );
}

export function isCapacitorNativeRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as { Capacitor?: { isNativePlatform?: () => boolean } })
    .Capacitor;
  try {
    return typeof cap?.isNativePlatform === 'function' && cap.isNativePlatform();
  } catch {
    return false;
  }
}

export function computeUserInitials(name: string, fallback = 'TR'): string {
  const cleaned = name
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim();
  if (!cleaned) return fallback;
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  const single = parts[0];
  if (single.length >= 2) {
    return single.slice(0, 2).toUpperCase();
  }
  return single.toUpperCase() || fallback;
}

export function getDefaultBackendRestUrl(): string {
  const raw =
    (typeof import.meta !== 'undefined' &&
      (import.meta as { env?: Record<string, string | undefined> }).env
        ?.VITE_API_URL) ||
    '';
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (trimmed) return trimmed;
  if (isCapacitorNativeRuntime()) return DEFAULT_VPS_BACKEND_URL;
  if (typeof window === 'undefined') return DEFAULT_VPS_BACKEND_URL;
  if (window.location.protocol !== 'https:' || isLocalHostRuntime()) {
    return DEFAULT_VPS_BACKEND_URL;
  }
  // On HTTPS web deployments without VITE_API_URL, avoid firing mixed-content HTTP requests.
  return '';
}

export function normalizeRestBaseUrl(restUrl?: string): string {
  const trimmed = (restUrl || '').trim().replace(/\/+$/, '');
  return trimmed || getDefaultBackendRestUrl();
}

export function deriveWsBaseUrl(restOrWsUrl?: string): string {
  const raw = (restOrWsUrl || '').trim();
  const base = raw || getDefaultBackendRestUrl();
  if (!base) return '';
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
  const wsBase = deriveWsBaseUrl(restOrWsUrl);
  return wsBase ? `${wsBase}/ws/option-chain` : '';
}

export function deriveOiAlertsWsUrl(restOrWsUrl?: string): string {
  const raw = (restOrWsUrl || '').trim();
  if (!raw) {
    const wsBase = deriveWsBaseUrl(getDefaultBackendRestUrl());
    return wsBase ? `${wsBase}/ws/oi-alerts` : '';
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
    const wsBase = deriveWsBaseUrl(raw);
    return wsBase ? `${wsBase}/ws/oi-alerts` : '';
  }
}

export function sanitizeWebSocketUrl(rawWsUrl?: string): string {
  const trimmed = (rawWsUrl || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    parsed.searchParams.delete('token');
    parsed.searchParams.delete('access_token');
    parsed.searchParams.delete('upstox_token');
    return parsed.toString();
  } catch {
    return trimmed
      .replace(/([?&])(token|access_token|upstox_token)=[^&#]*/gi, '$1')
      .replace(/[?&]+$/, '');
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

export function getStoredUpstoxSessionId(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (window.localStorage.getItem(UPSTOX_SESSION_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function setStoredUpstoxSessionId(sessionId: string): void {
  if (typeof window === 'undefined') return;
  const clean = sessionId.trim();
  try {
    if (clean) {
      window.localStorage.setItem(UPSTOX_SESSION_STORAGE_KEY, clean);
    } else {
      window.localStorage.removeItem(UPSTOX_SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function clearStoredUpstoxSessionId(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(UPSTOX_SESSION_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getStoredUserProfile(): UserProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(USER_PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    const name = typeof parsed.name === 'string' ? parsed.name.trim() : '';
    if (!name) return null;
    return {
      name,
      initials:
        typeof parsed.initials === 'string' && parsed.initials.trim()
          ? parsed.initials.trim().toUpperCase().slice(0, 2)
          : computeUserInitials(name, 'UP'),
      userId: typeof parsed.userId === 'string' ? parsed.userId.trim() : undefined,
      email: typeof parsed.email === 'string' ? parsed.email.trim() : undefined,
      broker: typeof parsed.broker === 'string' ? parsed.broker.trim() : undefined,
      source: parsed.source,
    };
  } catch {
    return null;
  }
}

export function setStoredUserProfile(profile: UserProfile | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (profile && profile.name.trim()) {
      window.localStorage.setItem(USER_PROFILE_STORAGE_KEY, JSON.stringify(profile));
    } else {
      window.localStorage.removeItem(USER_PROFILE_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function clearStoredUserProfile(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(USER_PROFILE_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getStoredFeedConfig(): FeedConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(FEED_CONFIG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FeedConfig>;
    if (!parsed || typeof parsed !== 'object') return null;
    const restUrl =
      typeof parsed.restUrl === 'string'
        ? parsed.restUrl.trim().replace(/\/+$/, '')
        : '';
    const wsUrl = sanitizeWebSocketUrl(
      typeof parsed.wsUrl === 'string' ? parsed.wsUrl.trim() : ''
    );
    const apiToken =
      typeof parsed.apiToken === 'string' ? parsed.apiToken.trim() : '';
    const clientId =
      typeof parsed.clientId === 'string' ? parsed.clientId.trim() : '';
    if (!restUrl && !wsUrl && !apiToken && !clientId) {
      return null;
    }
    return {
      restUrl,
      wsUrl: wsUrl || (restUrl ? deriveOptionChainWsUrl(restUrl) : ''),
      apiToken,
      clientId,
    };
  } catch {
    return null;
  }
}

export function setStoredFeedConfig(config: FeedConfig | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!config) {
      window.localStorage.removeItem(FEED_CONFIG_STORAGE_KEY);
      return;
    }
    const clean: FeedConfig = {
      restUrl: (config.restUrl || '').trim().replace(/\/+$/, ''),
      wsUrl: sanitizeWebSocketUrl((config.wsUrl || '').trim()),
      apiToken: (config.apiToken || '').trim(),
      clientId: (config.clientId || '').trim(),
    };
    if (!clean.restUrl && !clean.wsUrl && !clean.apiToken && !clean.clientId) {
      window.localStorage.removeItem(FEED_CONFIG_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(FEED_CONFIG_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // ignore storage errors
  }
}

export function getStoredUpstoxLoggedOut(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(UPSTOX_LOGGED_OUT_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setStoredUpstoxLoggedOut(loggedOut: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (loggedOut) {
      window.localStorage.setItem(UPSTOX_LOGGED_OUT_STORAGE_KEY, '1');
    } else {
      window.localStorage.removeItem(UPSTOX_LOGGED_OUT_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function getStoredUserForcedMock(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(USER_FORCED_MOCK_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setStoredUserForcedMock(forced: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (forced) {
      window.localStorage.setItem(USER_FORCED_MOCK_STORAGE_KEY, '1');
    } else {
      window.localStorage.removeItem(USER_FORCED_MOCK_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function parseUserProfilePayload(
  raw: unknown,
  source: UserProfile['source'] = 'BACKEND_SESSION'
): UserProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (
    obj.authenticated === false ||
    obj.connected === false ||
    obj.logged_in === false ||
    obj.loggedIn === false
  ) {
    return null;
  }
  const nested =
    (obj.data && typeof obj.data === 'object' ? (obj.data as Record<string, unknown>) : null) ||
    (obj.profile && typeof obj.profile === 'object'
      ? (obj.profile as Record<string, unknown>)
      : null) ||
    (obj.user && typeof obj.user === 'object' ? (obj.user as Record<string, unknown>) : null) ||
    obj;
  if (
    nested.authenticated === false ||
    nested.connected === false ||
    nested.logged_in === false ||
    nested.loggedIn === false
  ) {
    return null;
  }

  const rawName = String(
    nested.user_name ||
      nested.userName ||
      nested.full_name ||
      nested.fullName ||
      nested.display_name ||
      nested.displayName ||
      nested.name ||
      ''
  ).trim();
  const userId = String(
    nested.user_id ||
      nested.userId ||
      nested.client_id ||
      nested.clientId ||
      nested.ucc ||
      ''
  ).trim();
  const email = String(nested.email || '').trim();
  const broker = String(nested.broker || 'UPSTOX').trim();

  const resolvedName =
    rawName ||
    (email ? email.split('@')[0].replace(/[._-]+/g, ' ').trim() : '') ||
    (userId ? `Upstox ${userId}` : '');
  if (!resolvedName) return null;

  return {
    name: resolvedName,
    initials: computeUserInitials(resolvedName, 'UP'),
    userId: userId || undefined,
    email: email || undefined,
    broker: broker || undefined,
    source,
  };
}

export function decodeUpstoxJwtProfile(token: string): UserProfile | null {
  const parts = token.trim().split('.');
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (base64.length % 4)) % 4;
    const padded = base64 + '='.repeat(padLen);
    const jsonStr =
      typeof window !== 'undefined' && typeof window.atob === 'function'
        ? decodeURIComponent(
            Array.from(window.atob(padded))
              .map((c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`)
              .join('')
          )
        : '';
    if (!jsonStr) return null;
    const claims = JSON.parse(jsonStr) as Record<string, unknown>;
    const combinedGiven = [claims.given_name, claims.family_name]
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .join(' ')
      .trim();
    const name = String(
      claims.user_name ||
        claims.userName ||
        claims.name ||
        combinedGiven ||
        ''
    ).trim();
    const userId = String(claims.user_id || claims.userId || claims.sub || '').trim();
    const email = String(claims.email || '').trim();

    if (!name && !userId && !email) return null;

    const displayName =
      name ||
      (email ? email.split('@')[0].replace(/[._-]+/g, ' ').trim() : '') ||
      `Upstox (${userId})`;
    return {
      name: displayName,
      initials: computeUserInitials(name || userId || displayName, 'UP'),
      userId: userId || undefined,
      email: email || undefined,
      broker: 'UPSTOX',
      source: 'JWT_TOKEN',
    };
  } catch {
    return null;
  }
}

export interface ConsumedHashAuthResult {
  code: string | null;
  token: string | null;
  sessionId: string | null;
  authError: string | null;
  profile: UserProfile | null;
}

let cachedConsumedAuthHash: ConsumedHashAuthResult | null = null;
const inFlightCodeExchanges = new Map<
  string,
  Promise<{
    ok: boolean;
    sessionId?: string;
    token?: string;
    profile?: UserProfile | null;
    error?: string;
  }>
>();

export function consumeUpstoxAuthFromHash(): ConsumedHashAuthResult {
  if (typeof window === 'undefined') {
    return { code: null, token: null, sessionId: null, authError: null, profile: null };
  }
  const rawHash = window.location.hash || '';
  if (!rawHash || rawHash.length <= 1) {
    return (
      cachedConsumedAuthHash || {
        code: null,
        token: null,
        sessionId: null,
        authError: null,
        profile: null,
      }
    );
  }

  const hashBody = rawHash.startsWith('#') ? rawHash.slice(1) : rawHash;
  const params = new URLSearchParams(hashBody);
  const hashCode = (params.get('upstox_code') || '').trim();
  const hashToken = (params.get('upstox_token') || '').trim();
  const hashSessionId = (
    params.get('upstox_session_id') ||
    params.get('session_id') ||
    ''
  ).trim();
  const hashError = (params.get('upstox_auth_error') || '').trim();
  const hashUserName = (
    params.get('upstox_user_name') ||
    params.get('user_name') ||
    params.get('name') ||
    ''
  ).trim();
  const hashUserId = (
    params.get('upstox_user_id') ||
    params.get('user_id') ||
    ''
  ).trim();
  const hashEmail = (params.get('email') || '').trim();

  if (!hashCode && !hashToken && !hashSessionId && !hashError) {
    return (
      cachedConsumedAuthHash || {
        code: null,
        token: null,
        sessionId: null,
        authError: null,
        profile: null,
      }
    );
  }

  if (hashCode || hashToken || hashSessionId) {
    setStoredUpstoxLoggedOut(false);
    setStoredUserForcedMock(false);
  }
  if (hashToken) {
    setStoredUpstoxToken(hashToken);
  }
  if (hashSessionId) {
    setStoredUpstoxSessionId(hashSessionId);
  }

  let hashProfile: UserProfile | null = null;
  if (hashUserName || hashUserId || hashEmail) {
    const resolvedName = hashUserName || `Upstox ${hashUserId}`;
    hashProfile = {
      name: resolvedName,
      initials: computeUserInitials(resolvedName, 'UP'),
      userId: hashUserId || undefined,
      email: hashEmail || undefined,
      broker: 'UPSTOX',
      source: 'BACKEND_SESSION',
    };
    setStoredUserProfile(hashProfile);
  }

  // Clear sensitive OAuth params from URL immediately once captured
  try {
    const cleanUrl = `${window.location.pathname}${window.location.search}`;
    window.history.replaceState(null, '', cleanUrl || '/');
  } catch {
    try {
      window.location.hash = '';
    } catch {
      // ignore
    }
  }

  cachedConsumedAuthHash = {
    code: hashCode || null,
    token: hashToken || null,
    sessionId: hashSessionId || null,
    authError: hashError || null,
    profile: hashProfile,
  };

  return cachedConsumedAuthHash;
}

export function consumeUpstoxTokenFromHash(): {
  token: string | null;
  authError: string | null;
  profile: UserProfile | null;
} {
  const res = consumeUpstoxAuthFromHash();
  return {
    token: res.token,
    authError: res.authError,
    profile: res.profile,
  };
}

export function resolveActiveUpstoxToken(explicitToken?: string): string {
  const manual = (explicitToken || '').trim();
  if (manual) return manual;
  return getStoredUpstoxToken();
}

export function resolveActiveUpstoxSessionId(explicitSessionId?: string): string {
  const manual = (explicitSessionId || '').trim();
  if (manual) return manual;
  return getStoredUpstoxSessionId();
}

export function buildBackendHeaders(
  explicitToken?: string,
  extraHeaders?: Record<string, string>,
  explicitSessionId?: string
): Record<string, string> {
  const headers: Record<string, string> = { ...(extraHeaders || {}) };
  const token = resolveActiveUpstoxToken(explicitToken);
  const sessionId = resolveActiveUpstoxSessionId(explicitSessionId);
  if (sessionId) {
    headers['X-Upstox-Session'] = sessionId;
  }
  if (token) {
    headers['X-Upstox-Token'] = token;
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export async function exchangeUpstoxSessionCode(
  restUrl: string | undefined,
  code: string
): Promise<{
  ok: boolean;
  sessionId?: string;
  token?: string;
  profile?: UserProfile | null;
  error?: string;
}> {
  const cleanCode = code.trim();
  if (!cleanCode) {
    return { ok: false, error: 'Missing OAuth exchange code.' };
  }

  const cleanBase = normalizeRestBaseUrl(restUrl);
  if (!cleanBase) {
    return {
      ok: false,
      error:
        'Backend REST API URL is not configured. Set VITE_API_URL or configure it in Feed & WebSocket Settings.',
    };
  }

  const existingPromise = inFlightCodeExchanges.get(cleanCode);
  if (existingPromise) {
    return existingPromise;
  }

  const promise = (async () => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 12_000);
    try {
      const res = await fetch(`${cleanBase}/api/auth/session/exchange`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ code: cleanCode }),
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
            `Session exchange failed with HTTP ${res.status} at ${cleanBase}/api/auth/session/exchange.`,
        };
      }

      const json = (await res.json()) as Record<string, unknown>;
      const nested =
        (json?.data && typeof json.data === 'object'
          ? (json.data as Record<string, unknown>)
          : null) || json;

      const sessionId = String(
        json?.session_id ||
          json?.sessionId ||
          nested?.session_id ||
          nested?.sessionId ||
          ''
      ).trim();

      const accessToken = String(
        json?.access_token ||
          json?.upstox_token ||
          json?.token ||
          nested?.access_token ||
          nested?.upstox_token ||
          nested?.token ||
          ''
      ).trim();

      const parsedProfile = parseUserProfilePayload(json, 'BACKEND_SESSION');

      setStoredUpstoxLoggedOut(false);
      setStoredUserForcedMock(false);
      if (sessionId) {
        setStoredUpstoxSessionId(sessionId);
      }
      if (accessToken) {
        setStoredUpstoxToken(accessToken);
      }
      if (parsedProfile) {
        setStoredUserProfile(parsedProfile);
      }

      return {
        ok: true,
        sessionId: sessionId || undefined,
        token: accessToken || undefined,
        profile: parsedProfile,
      };
    } catch (err) {
      window.clearTimeout(timer);
      return {
        ok: false,
        error:
          err instanceof DOMException && err.name === 'AbortError'
            ? `Timed out exchanging Upstox session at ${cleanBase}/api/auth/session/exchange.`
            : `Failed to reach ${cleanBase}/api/auth/session/exchange.`,
      };
    }
  })();

  inFlightCodeExchanges.set(cleanCode, promise);
  return promise;
}

export async function fetchUpstoxUserProfile(
  restUrl?: string,
  explicitToken?: string,
  clientId?: string,
  explicitSessionId?: string
): Promise<UserProfile | null> {
  const activeToken = resolveActiveUpstoxToken(explicitToken);
  const activeSessionId = resolveActiveUpstoxSessionId(explicitSessionId);
  const cleanClientId = (clientId || '').trim();
  const cleanBase = normalizeRestBaseUrl(restUrl);

  if (!activeToken && !activeSessionId) return null;

  const headers = buildBackendHeaders(activeToken, undefined, activeSessionId);

  // 1. Try backend session/profile endpoints first (only when activeToken is present)
  if (cleanBase && activeToken) {
    for (const url of [
      `${cleanBase}/api/auth/upstox/profile`,
      `${cleanBase}/api/auth/upstox/session`,
      `${cleanBase}/api/user/profile`,
      `${cleanBase}/api/profile`,
    ]) {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 3000);
      try {
        const res = await fetch(url, {
          credentials: 'include',
          headers,
          signal: controller.signal,
        });
        window.clearTimeout(timer);
        if (res.status === 404) {
          break;
        }
        if (res.ok) {
          const json = await res.json();
          const parsed = parseUserProfilePayload(json, 'BACKEND_SESSION');
          if (parsed) return parsed;
        }
      } catch {
        window.clearTimeout(timer);
      }
    }
  }

  if (!activeToken) {
    if (activeSessionId && cleanClientId) {
      return {
        name: cleanClientId,
        initials: computeUserInitials(cleanClientId, 'UP'),
        userId: cleanClientId,
        broker: 'UPSTOX',
        source: 'CLIENT_ID',
      };
    }
    return activeSessionId
      ? {
          name: 'Upstox Trader',
          initials: 'UP',
          broker: 'UPSTOX',
          source: 'CLIENT_ID',
        }
      : null;
  }

  // 2. Try Upstox official v2 profile endpoint directly with user's Bearer token
  {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    try {
      const res = await fetch('https://api.upstox.com/v2/user/profile', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${activeToken}`,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });
      window.clearTimeout(timer);
      if (res.ok) {
        const json = await res.json();
        const parsed = parseUserProfilePayload(json, 'UPSTOX_API');
        if (parsed) return parsed;
      }
    } catch {
      window.clearTimeout(timer);
    }
  }

  // 3. Decode JWT claims from the Upstox access token if available
  const jwtProfile = decodeUpstoxJwtProfile(activeToken);
  if (jwtProfile) return jwtProfile;

  // 4. Fallback to configured Client ID or neutral Upstox session label
  if (cleanClientId) {
    return {
      name: cleanClientId,
      initials: computeUserInitials(cleanClientId, 'UP'),
      userId: cleanClientId,
      broker: 'UPSTOX',
      source: 'CLIENT_ID',
    };
  }

  return {
    name: 'Upstox Trader',
    initials: 'UP',
    broker: 'UPSTOX',
    source: 'CLIENT_ID',
  };
}

export async function restoreBackendUpstoxSession(
  restUrl?: string,
  explicitToken?: string,
  explicitSessionId?: string
): Promise<{
  profile: UserProfile | null;
  sessionId?: string;
  token?: string;
  authenticated: boolean;
  reachable: boolean;
  notFound?: boolean;
}> {
  const cleanBase = normalizeRestBaseUrl(restUrl);
  const cleanExplicitToken = (explicitToken || '').trim();
  const activeSession = resolveActiveUpstoxSessionId(explicitSessionId);
  if (!cleanBase || !cleanExplicitToken || getStoredUpstoxLoggedOut()) {
    return { profile: null, authenticated: false, reachable: false };
  }

  const headers = buildBackendHeaders(
    cleanExplicitToken || undefined,
    undefined,
    activeSession
  );
  let sawReachableUnauth = false;
  let sawNotFound = false;

  for (const url of [`${cleanBase}/api/auth/upstox/profile`]) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3000);
    try {
      const res = await fetch(url, {
        credentials: 'include',
        headers,
        signal: controller.signal,
      });
      window.clearTimeout(timer);
      if (res.status === 404) {
        sawNotFound = true;
        return {
          profile: null,
          authenticated: false,
          reachable: false,
          notFound: true,
        };
      }
      if (res.status === 401 || res.status === 403) {
        sawReachableUnauth = true;
        continue;
      }
      if (res.ok) {
        const json = (await res.json()) as Record<string, unknown>;
        if (
          json &&
          typeof json === 'object' &&
          (json.authenticated === false ||
            json.connected === false ||
            json.logged_in === false ||
            json.loggedIn === false)
        ) {
          sawReachableUnauth = true;
          continue;
        }
        const nested =
          (json?.data && typeof json.data === 'object'
            ? (json.data as Record<string, unknown>)
            : null) || json;
        const sessionId = String(
          json?.session_id ||
            json?.sessionId ||
            nested?.session_id ||
            nested?.sessionId ||
            ''
        ).trim();
        const sessionToken = String(
          json?.access_token ||
            json?.upstox_token ||
            json?.token ||
            nested?.access_token ||
            nested?.upstox_token ||
            nested?.token ||
            ''
        ).trim();
        const profile = parseUserProfilePayload(json, 'BACKEND_SESSION');
        if (profile || sessionToken || sessionId) {
          return {
            profile,
            sessionId: sessionId || undefined,
            token: sessionToken || undefined,
            authenticated: true,
            reachable: true,
          };
        }
      }
    } catch {
      window.clearTimeout(timer);
    }
  }

  return {
    profile: null,
    authenticated: false,
    reachable: sawReachableUnauth,
    notFound: sawNotFound && !sawReachableUnauth,
  };
}

export async function logoutBackendSession(
  restUrl?: string,
  explicitToken?: string,
  explicitSessionId?: string
): Promise<void> {
  const cleanBase = normalizeRestBaseUrl(restUrl);
  if (!cleanBase) return;
  const headers = buildBackendHeaders(explicitToken, undefined, explicitSessionId);
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 4000);
  try {
    await fetch(`${cleanBase}/api/auth/logout`, {
      method: 'POST',
      credentials: 'include',
      headers,
      signal: controller.signal,
    });
  } catch {
    // ignore network errors so client logout always completes
  } finally {
    window.clearTimeout(timer);
  }
}

export async function requestUpstoxLoginUrl(
  restUrl?: string
): Promise<{ ok: boolean; authUrl?: string; error?: string }> {
  const cleanBase = normalizeRestBaseUrl(restUrl);
  if (!cleanBase) {
    return {
      ok: false,
      error:
        'Backend REST API URL is not configured. Set VITE_API_URL or configure it in Feed & WebSocket Settings.',
    };
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(`${cleanBase}/api/auth/upstox/login`, {
      method: 'GET',
      credentials: 'include',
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

// ============================================================================
// HTTP 429 Rate-Limit Cooldown, Backoff & In-Flight Request Deduplication
// ============================================================================

export interface BackendRateLimitState {
  limited: boolean;
  untilMs: number;
  remainingMs: number;
  attempt: number;
  reason: string;
}

interface InternalRateLimitEntry {
  untilMs: number;
  attempt: number;
  reason: string;
  lastTriggeredMs: number;
}

const rateLimitByHost = new Map<string, InternalRateLimitEntry>();
const rateLimitListeners = new Set<() => void>();

function normalizeRateLimitHostKey(restUrl?: string): string {
  const clean = normalizeRestBaseUrl(restUrl);
  return clean || '__DEFAULT_BACKEND__';
}

function notifyRateLimitListeners(): void {
  for (const listener of rateLimitListeners) {
    try {
      listener();
    } catch {
      // ignore subscriber errors
    }
  }
}

export function isRateLimitStatus(status?: number, detail?: string): boolean {
  if (status === 429) return true;
  if (!detail) return false;
  return /too many requests|rate[\s_-]*limit|\bhttp\s*429\b|\b429\b/i.test(
    detail
  );
}

export function computeBackoffMs(
  attempt = 0,
  baseMs = 5000,
  maxMs = 60000
): number {
  const exp = Math.min(maxMs, Math.round(baseMs * Math.pow(2, Math.max(0, attempt))));
  const jitter = Math.floor(Math.random() * 450);
  return Math.min(maxMs, exp + jitter);
}

export function parseRetryAfterMs(
  retryAfterHeader?: string | number | null,
  attempt = 0
): number {
  if (typeof retryAfterHeader === 'number' && Number.isFinite(retryAfterHeader)) {
    return Math.max(3000, Math.min(90000, Math.round(retryAfterHeader)));
  }
  if (typeof retryAfterHeader === 'string') {
    const trimmed = retryAfterHeader.trim();
    if (trimmed) {
      const secs = Number(trimmed);
      if (Number.isFinite(secs) && secs >= 0) {
        return Math.max(3000, Math.min(90000, Math.round(secs * 1000)));
      }
      const targetMs = Date.parse(trimmed);
      if (!Number.isNaN(targetMs)) {
        const diff = targetMs - Date.now();
        if (diff > 0) {
          return Math.max(3000, Math.min(90000, Math.round(diff)));
        }
      }
    }
  }
  return computeBackoffMs(attempt, 6000, 60000);
}

export function noteBackendRateLimit(
  restUrl?: string,
  retryAfterHeaderOrMs?: string | number | null,
  reason = 'HTTP 429: Too many requests'
): number {
  const key = normalizeRateLimitHostKey(restUrl);
  const now = Date.now();
  const prev = rateLimitByHost.get(key);
  const nextAttempt =
    prev && now - prev.lastTriggeredMs < 120_000 ? prev.attempt + 1 : 0;

  const cooldownMs = parseRetryAfterMs(retryAfterHeaderOrMs, nextAttempt);
  const nextUntil = Math.max(prev?.untilMs ?? 0, now + cooldownMs);

  rateLimitByHost.set(key, {
    untilMs: nextUntil,
    attempt: nextAttempt,
    reason,
    lastTriggeredMs: now,
  });

  notifyRateLimitListeners();
  return Math.max(cooldownMs, nextUntil - now);
}

export function clearBackendRateLimit(restUrl?: string): void {
  const key = normalizeRateLimitHostKey(restUrl);
  if (rateLimitByHost.has(key)) {
    rateLimitByHost.delete(key);
    notifyRateLimitListeners();
  }
}

export function getBackendRateLimitRemainingMs(restUrl?: string): number {
  const key = normalizeRateLimitHostKey(restUrl);
  const entry = rateLimitByHost.get(key);
  if (!entry) return 0;
  const rem = entry.untilMs - Date.now();
  if (rem <= 0) {
    return 0;
  }
  return rem;
}

export function getBackendRateLimitInfo(
  restUrl?: string
): BackendRateLimitState {
  const key = normalizeRateLimitHostKey(restUrl);
  const entry = rateLimitByHost.get(key);
  if (!entry) {
    return {
      limited: false,
      untilMs: 0,
      remainingMs: 0,
      attempt: 0,
      reason: '',
    };
  }
  const remainingMs = Math.max(0, entry.untilMs - Date.now());
  return {
    limited: remainingMs > 0,
    untilMs: entry.untilMs,
    remainingMs,
    attempt: entry.attempt,
    reason: entry.reason,
  };
}

export function subscribeBackendRateLimit(listener: () => void): () => void {
  rateLimitListeners.add(listener);
  return () => {
    rateLimitListeners.delete(listener);
  };
}

const inFlightDedupeMap = new Map<string, Promise<unknown>>();

export function runWithInFlightDedupe<T>(
  key: string,
  task: () => Promise<T>
): Promise<T> {
  const existing = inFlightDedupeMap.get(key) as Promise<T> | undefined;
  if (existing) {
    return existing;
  }
  const promise = task().finally(() => {
    if (inFlightDedupeMap.get(key) === promise) {
      inFlightDedupeMap.delete(key);
    }
  });
  inFlightDedupeMap.set(key, promise);
  return promise;
}

// ============================================================================
// Trading Mode Persistence & Live Broker Order API Client
// ============================================================================

export const TRADING_MODE_STORAGE_KEY = 'option_chalisa_trading_mode_v1';

export function getStoredTradingMode(): 'virtual' | 'live' {
  if (typeof window === 'undefined') return 'virtual';
  try {
    const raw = (window.localStorage.getItem(TRADING_MODE_STORAGE_KEY) || '')
      .trim()
      .toLowerCase();
    return raw === 'live' ? 'live' : 'virtual';
  } catch {
    return 'virtual';
  }
}

export function setStoredTradingMode(mode: 'virtual' | 'live'): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TRADING_MODE_STORAGE_KEY, mode);
  } catch {
    // ignore storage quota / privacy errors
  }
}

export interface LiveOrderLegPayload {
  symbol: string;
  expiry: string;
  side: 'BUY' | 'SELL';
  type: 'CE' | 'PE';
  strike: number;
  lots: number;
  price: number;
  quantity?: number;
}

export interface LiveOrderResultItem {
  index: number;
  mode: 'live';
  symbol: string;
  expiry: string;
  side: 'BUY' | 'SELL';
  type: 'CE' | 'PE';
  strike: number;
  lots: number;
  quantity: number;
  price: number;
  status: 'EXECUTED' | 'OPEN' | 'PENDING' | 'REJECTED' | 'FAILED';
  broker_order_id?: string | null;
  error_message?: string | null;
  timestamp: string;
}

export interface PlaceLiveOrdersResponse {
  ok: boolean;
  status?: number;
  error?: string;
  mode?: 'live';
  idempotency_key?: string;
  idempotent_replay?: boolean;
  placed_count?: number;
  failed_count?: number;
  results?: LiveOrderResultItem[];
}

export async function placeLiveBrokerOrders(params: {
  restUrl?: string;
  explicitToken?: string;
  explicitSessionId?: string;
  idempotencyKey: string;
  orderType: 'MARKET' | 'LIMIT';
  product: 'I' | 'D';
  legs: LiveOrderLegPayload[];
}): Promise<PlaceLiveOrdersResponse> {
  const cleanBase = normalizeRestBaseUrl(params.restUrl);
  if (!cleanBase) {
    return {
      ok: false,
      error:
        'Backend REST API URL is not configured. Set it in Feed & WebSocket Settings before placing live orders.',
    };
  }
  const cleanKey = params.idempotencyKey.trim();
  if (!cleanKey || cleanKey.length < 8) {
    return {
      ok: false,
      error: 'Invalid idempotency key for live order placement.',
    };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 25_000);
  try {
    const res = await fetch(`${cleanBase}/api/orders/place`, {
      method: 'POST',
      credentials: 'include',
      headers: buildBackendHeaders(
        params.explicitToken,
        {
          'Content-Type': 'application/json',
          'Idempotency-Key': cleanKey,
        },
        params.explicitSessionId
      ),
      body: JSON.stringify({
        mode: 'live',
        idempotency_key: cleanKey,
        order_type: params.orderType,
        product: params.product,
        legs: params.legs,
      }),
      signal: controller.signal,
    });
    window.clearTimeout(timer);

    let json: Record<string, unknown> = {};
    try {
      const parsed = await res.json();
      if (parsed && typeof parsed === 'object') {
        json = parsed as Record<string, unknown>;
      }
    } catch {
      // ignore non-JSON body
    }

    if (!res.ok) {
      const detail = String(
        json.detail || json.error || json.message || ''
      ).trim();
      if (res.status === 401) {
        return {
          ok: false,
          status: 401,
          error:
            detail ||
            'Upstox broker session expired or not connected. Please reconnect Upstox to place live orders.',
        };
      }
      if (res.status === 409) {
        return {
          ok: false,
          status: 409,
          error:
            detail ||
            'Duplicate order request is already in progress. Please check your Orders tab.',
        };
      }
      if (res.status === 429) {
        return {
          ok: false,
          status: 429,
          error:
            detail ||
            'Too many order requests. Please wait a moment and try again.',
        };
      }
      return {
        ok: false,
        status: res.status,
        error:
          detail ||
          `Broker order API failed with HTTP ${res.status}. No duplicate order was sent.`,
      };
    }

    return {
      ok: true,
      status: res.status,
      mode: 'live',
      idempotency_key: String(json.idempotency_key || cleanKey),
      idempotent_replay: Boolean(json.idempotent_replay),
      placed_count: Number(json.placed_count || 0),
      failed_count: Number(json.failed_count || 0),
      results: Array.isArray(json.results)
        ? (json.results as LiveOrderResultItem[])
        : [],
    };
  } catch (err) {
    window.clearTimeout(timer);
    return {
      ok: false,
      error:
        err instanceof DOMException && err.name === 'AbortError'
          ? 'Live order request timed out. Check your broker order book before retrying.'
          : 'Unable to reach backend order API. Verify your backend server is running.',
    };
  }
}


