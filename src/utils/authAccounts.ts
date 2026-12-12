export type RegisteredAccountStatus = 'ACTIVE' | 'INACTIVE';

export interface RegisteredAccountPublic {
  id: string;
  name: string;
  contact: string;
  contactType: 'EMAIL' | 'MOBILE';
  upstoxClientId?: string;
  joinedAt: string;
  lastLoginAt: string;
  status: RegisteredAccountStatus;
}

interface StoredRegisteredAccount extends RegisteredAccountPublic {
  passwordHash: string;
  passwordSalt: string;
}

const ACCOUNTS_STORAGE_KEY = 'option_chalisa_registered_accounts_v1';
const ACTIVE_ACCOUNT_ID_KEY = 'option_chalisa_active_account_id_v1';

function readAccountsRaw(): StoredRegisteredAccount[] {
  try {
    const raw = window.localStorage.getItem(ACCOUNTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is StoredRegisteredAccount =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        typeof item.contact === 'string' &&
        typeof item.passwordHash === 'string' &&
        typeof item.passwordSalt === 'string'
    );
  } catch {
    return [];
  }
}

function writeAccountsRaw(records: StoredRegisteredAccount[]): void {
  try {
    window.localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // ignore storage quota errors
  }
}

function toPublicAccount(rec: StoredRegisteredAccount): RegisteredAccountPublic {
  return {
    id: rec.id,
    name: rec.name,
    contact: rec.contact,
    contactType: rec.contactType,
    upstoxClientId: rec.upstoxClientId || undefined,
    joinedAt: rec.joinedAt,
    lastLoginAt: rec.lastLoginAt,
    status: rec.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
  };
}

export function normalizeContactInput(raw: string): {
  valid: boolean;
  contact: string;
  contactType: 'EMAIL' | 'MOBILE';
  error?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      valid: false,
      contact: '',
      contactType: 'EMAIL',
      error: 'Please enter your email address or mobile number.',
    };
  }

  if (trimmed.includes('@')) {
    const emailLower = trimmed.toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!emailRegex.test(emailLower)) {
      return {
        valid: false,
        contact: emailLower,
        contactType: 'EMAIL',
        error: 'Please enter a valid email address.',
      };
    }
    return {
      valid: true,
      contact: emailLower,
      contactType: 'EMAIL',
    };
  }

  const digitsOnly = trimmed.replace(/[\s\-().+]/g, '');
  if (!/^\d+$/.test(digitsOnly)) {
    return {
      valid: false,
      contact: trimmed,
      contactType: 'MOBILE',
      error: 'Enter a valid email address or 10-digit mobile number.',
    };
  }

  let normalizedMobile = digitsOnly;
  if (normalizedMobile.length === 12 && normalizedMobile.startsWith('91')) {
    normalizedMobile = normalizedMobile.slice(2);
  } else if (normalizedMobile.length === 11 && normalizedMobile.startsWith('0')) {
    normalizedMobile = normalizedMobile.slice(1);
  }

  if (normalizedMobile.length < 10 || normalizedMobile.length > 15) {
    return {
      valid: false,
      contact: normalizedMobile,
      contactType: 'MOBILE',
      error: 'Mobile number must be 10 to 15 digits.',
    };
  }

  return {
    valid: true,
    contact: normalizedMobile,
    contactType: 'MOBILE',
  };
}

function generateSaltHex(): string {
  const bytes = new Uint8Array(16);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function timingSafeHexEquals(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function derivePasswordHash(password: string, saltHex: string): Promise<string> {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const encoder = new TextEncoder();
    const keyMaterial = await window.crypto.subtle.importKey(
      'raw',
      encoder.encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const derivedBits = await window.crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: encoder.encode(saltHex),
        iterations: 100_000,
        hash: 'SHA-256',
      },
      keyMaterial,
      256
    );
    return `pbkdf2_v1:${bytesToHex(new Uint8Array(derivedBits))}`;
  }

  // Fallback hash only if WebCrypto subtle is unavailable (e.g. non-secure context)
  let h1 = 0x811c9dc5;
  const input = `${saltHex}:${password}`;
  for (let i = 0; i < input.length; i += 1) {
    h1 ^= input.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return `fnv_v1:${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export function loadRegisteredAccounts(): RegisteredAccountPublic[] {
  return readAccountsRaw()
    .map(toPublicAccount)
    .sort(
      (a, b) =>
        new Date(b.joinedAt).getTime() - new Date(a.joinedAt).getTime()
    );
}

export function getCurrentAuthAccount(): RegisteredAccountPublic | null {
  try {
    const activeId = window.localStorage.getItem(ACTIVE_ACCOUNT_ID_KEY);
    if (!activeId) return null;
    const match = readAccountsRaw().find((rec) => rec.id === activeId);
    if (!match || match.status === 'INACTIVE') {
      window.localStorage.removeItem(ACTIVE_ACCOUNT_ID_KEY);
      return null;
    }
    return toPublicAccount(match);
  } catch {
    return null;
  }
}

export function setCurrentAuthAccountId(accountId: string | null): void {
  try {
    if (!accountId) {
      window.localStorage.removeItem(ACTIVE_ACCOUNT_ID_KEY);
      return;
    }
    window.localStorage.setItem(ACTIVE_ACCOUNT_ID_KEY, accountId);
  } catch {
    // ignore storage errors
  }
}

export function logoutLocalAccount(): void {
  setCurrentAuthAccountId(null);
}

export async function registerAccount(params: {
  name: string;
  contact: string;
  password: string;
  upstoxClientId?: string;
}): Promise<
  { ok: true; account: RegisteredAccountPublic } | { ok: false; error: string }
> {
  const cleanName = params.name.trim();
  if (cleanName.length < 2) {
    return {
      ok: false,
      error: 'Name must be at least 2 characters long.',
    };
  }

  const normalized = normalizeContactInput(params.contact);
  if (!normalized.valid) {
    return {
      ok: false,
      error: normalized.error || 'Invalid email or mobile number.',
    };
  }

  if (params.password.length < 6) {
    return {
      ok: false,
      error: 'Password must be at least 6 characters long.',
    };
  }

  const cleanClientId = (params.upstoxClientId || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);

  const existing = readAccountsRaw();
  if (existing.some((rec) => rec.contact === normalized.contact)) {
    return {
      ok: false,
      error:
        'An account with this email or mobile number is already registered. Please log in.',
    };
  }

  const salt = generateSaltHex();
  const hash = await derivePasswordHash(params.password, salt);
  const nowIso = new Date().toISOString();
  const id = `usr_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 6)}`;

  const record: StoredRegisteredAccount = {
    id,
    name: cleanName,
    contact: normalized.contact,
    contactType: normalized.contactType,
    upstoxClientId: cleanClientId || undefined,
    joinedAt: nowIso,
    lastLoginAt: nowIso,
    status: 'ACTIVE',
    passwordSalt: salt,
    passwordHash: hash,
  };

  writeAccountsRaw([record, ...existing]);
  setCurrentAuthAccountId(record.id);

  return {
    ok: true,
    account: toPublicAccount(record),
  };
}

export async function loginWithAccount(params: {
  contact: string;
  password: string;
}): Promise<
  { ok: true; account: RegisteredAccountPublic } | { ok: false; error: string }
> {
  const normalized = normalizeContactInput(params.contact);
  if (!normalized.valid) {
    return {
      ok: false,
      error: normalized.error || 'Enter a valid registered email or mobile.',
    };
  }

  if (!params.password) {
    return {
      ok: false,
      error: 'Please enter your password.',
    };
  }

  const existing = readAccountsRaw();
  const idx = existing.findIndex((rec) => rec.contact === normalized.contact);
  if (idx < 0) {
    return {
      ok: false,
      error: 'No registered account found for this email or mobile.',
    };
  }

  const target = existing[idx];
  const candidateHash = await derivePasswordHash(
    params.password,
    target.passwordSalt
  );
  if (!timingSafeHexEquals(candidateHash, target.passwordHash)) {
    return {
      ok: false,
      error: 'Incorrect password. Please try again.',
    };
  }

  if (target.status === 'INACTIVE') {
    return {
      ok: false,
      error:
        'This account is currently Inactive. Activate it in the Registered Accounts List to sign in.',
    };
  }

  const updated: StoredRegisteredAccount = {
    ...target,
    lastLoginAt: new Date().toISOString(),
  };
  const nextList = [...existing];
  nextList[idx] = updated;
  writeAccountsRaw(nextList);
  setCurrentAuthAccountId(updated.id);

  return {
    ok: true,
    account: toPublicAccount(updated),
  };
}

export function toggleRegisteredAccountStatus(
  accountId: string
): RegisteredAccountPublic[] {
  const existing = readAccountsRaw();
  const next = existing.map((rec): StoredRegisteredAccount => {
    if (rec.id !== accountId) return rec;
    const nextStatus: RegisteredAccountStatus =
      rec.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    return {
      ...rec,
      status: nextStatus,
    };
  });
  writeAccountsRaw(next);

  const activeId = (() => {
    try {
      return window.localStorage.getItem(ACTIVE_ACCOUNT_ID_KEY);
    } catch {
      return null;
    }
  })();
  if (activeId === accountId) {
    const toggled = next.find((r) => r.id === accountId);
    if (toggled?.status === 'INACTIVE') {
      setCurrentAuthAccountId(null);
    }
  }

  return next
    .map(toPublicAccount)
    .sort(
      (a, b) =>
        new Date(b.joinedAt).getTime() - new Date(a.joinedAt).getTime()
    );
}

export function deleteRegisteredAccount(
  accountId: string
): RegisteredAccountPublic[] {
  const existing = readAccountsRaw();
  const next = existing.filter((rec) => rec.id !== accountId);
  writeAccountsRaw(next);

  const activeId = (() => {
    try {
      return window.localStorage.getItem(ACTIVE_ACCOUNT_ID_KEY);
    } catch {
      return null;
    }
  })();
  if (activeId === accountId) {
    setCurrentAuthAccountId(null);
  }

  return next
    .map(toPublicAccount)
    .sort(
      (a, b) =>
        new Date(b.joinedAt).getTime() - new Date(a.joinedAt).getTime()
    );
}

function escapeCsvCell(raw: string): string {
  const trimmedLeading = raw.replace(/^[\u0000-\u001F]+/, '');
  const safeValue = /^[=+\-@\t\r]/.test(trimmedLeading)
    ? `'${trimmedLeading}`
    : trimmedLeading;
  return `"${safeValue.replace(/"/g, '""')}"`;
}

export function exportAccountsAsCsv(accounts: RegisteredAccountPublic[]): string {
  const headers = [
    'ID',
    'Name',
    'Email / Mobile',
    'Contact Type',
    'Upstox Client ID',
    'Joined Date',
    'Last Login',
    'Active Status',
  ];
  const rows = accounts.map((acc) =>
    [
      acc.id,
      acc.name,
      acc.contact,
      acc.contactType,
      acc.upstoxClientId || '',
      acc.joinedAt,
      acc.lastLoginAt,
      acc.status,
    ]
      .map((val) => escapeCsvCell(String(val)))
      .join(',')
  );

  return [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
}

export function exportAccountsAsJson(accounts: RegisteredAccountPublic[]): string {
  const sanitized = accounts.map((acc) => ({
    id: acc.id,
    name: acc.name,
    contact: acc.contact,
    contactType: acc.contactType,
    upstoxClientId: acc.upstoxClientId || null,
    joinedAt: acc.joinedAt,
    lastLoginAt: acc.lastLoginAt,
    status: acc.status,
  }));
  return JSON.stringify(sanitized, null, 2);
}

export function triggerAccountFileDownload(
  filename: string,
  content: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
