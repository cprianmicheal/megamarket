import type { UserAccount } from '../types/store';

export const FIFTEEN_DAYS_MS = 15 * 24 * 60 * 60 * 1000;

const USER_TOKEN_KEY = 'ms_user_token_persisted';
const USER_EXPIRY_KEY = 'ms_user_token_expires_at';
const SAVED_USER_KEY = 'ms_persisted_user_account';
const ADMIN_TOKEN_KEY = 'ms_admin_token_persisted';
const ADMIN_EXPIRY_KEY = 'ms_admin_token_expires_at';
const POLICY_TOKEN_KEY = 'ms_policy_token_persisted';

function getStoredValidToken(tokenKey: string, expiryKey: string): string | null {
  try {
    const expiresAt = Number(localStorage.getItem(expiryKey) || 0);
    if (!expiresAt || Date.now() > expiresAt) {
      localStorage.removeItem(tokenKey);
      localStorage.removeItem(expiryKey);
      return null;
    }
    return localStorage.getItem(tokenKey) || null;
  } catch {
    return null;
  }
}

let inMemoryUserToken: string | null = getStoredValidToken(USER_TOKEN_KEY, USER_EXPIRY_KEY);
let inMemoryAdminToken: string | null = getStoredValidToken(ADMIN_TOKEN_KEY, ADMIN_EXPIRY_KEY);
let inMemoryPolicyToken: string | null = null;
try {
  inMemoryPolicyToken = localStorage.getItem(POLICY_TOKEN_KEY) || sessionStorage.getItem(POLICY_TOKEN_KEY);
} catch {
  inMemoryPolicyToken = null;
}

export function savePersistedUser(user: UserAccount | null): void {
  try {
    if (user) {
      localStorage.setItem(SAVED_USER_KEY, JSON.stringify(user));
      // Refresh 15-day expiry timestamp whenever user data is refreshed
      const currentExpiry = Number(localStorage.getItem(USER_EXPIRY_KEY) || 0);
      if (!currentExpiry || currentExpiry < Date.now() + 2 * 24 * 60 * 60 * 1000) {
        localStorage.setItem(USER_EXPIRY_KEY, String(Date.now() + FIFTEEN_DAYS_MS));
      }
    } else {
      localStorage.removeItem(SAVED_USER_KEY);
    }
  } catch {
    // quota or private browsing
  }
}

export function getPersistedUser(): UserAccount | null {
  try {
    const expiry = Number(localStorage.getItem(USER_EXPIRY_KEY) || 0);
    if (expiry && Date.now() > expiry) {
      // 15 days elapsed, session has expired
      localStorage.removeItem(SAVED_USER_KEY);
      localStorage.removeItem(USER_TOKEN_KEY);
      localStorage.removeItem(USER_EXPIRY_KEY);
      return null;
    }
    const raw = localStorage.getItem(SAVED_USER_KEY);
    return raw ? (JSON.parse(raw) as UserAccount) : null;
  } catch {
    return null;
  }
}

export function setClientUserToken(token: string | null, user?: UserAccount | null): void {
  inMemoryUserToken = token;
  try {
    if (token) {
      const expiresAt = Date.now() + FIFTEEN_DAYS_MS;
      localStorage.setItem(USER_TOKEN_KEY, token);
      localStorage.setItem(USER_EXPIRY_KEY, String(expiresAt));
      sessionStorage.setItem(USER_TOKEN_KEY, token);
      if (user) {
        savePersistedUser(user);
      }
    } else {
      localStorage.removeItem(USER_TOKEN_KEY);
      localStorage.removeItem(USER_EXPIRY_KEY);
      localStorage.removeItem(SAVED_USER_KEY);
      sessionStorage.removeItem(USER_TOKEN_KEY);
    }
  } catch {
    // ignore storage exceptions
  }
}

export function setClientAdminToken(token: string | null): void {
  inMemoryAdminToken = token;
  try {
    if (token) {
      const expiresAt = Date.now() + FIFTEEN_DAYS_MS;
      localStorage.setItem(ADMIN_TOKEN_KEY, token);
      localStorage.setItem(ADMIN_EXPIRY_KEY, String(expiresAt));
      sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(ADMIN_TOKEN_KEY);
      localStorage.removeItem(ADMIN_EXPIRY_KEY);
      sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    }
  } catch {
    // ignore
  }
}

export function setClientPolicyToken(token: string | null): void {
  inMemoryPolicyToken = token;
  try {
    if (token) {
      localStorage.setItem(POLICY_TOKEN_KEY, token);
      sessionStorage.setItem(POLICY_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(POLICY_TOKEN_KEY);
      sessionStorage.removeItem(POLICY_TOKEN_KEY);
    }
  } catch {
    // ignore
  }
}

export function getClientUserToken(): string | null {
  if (inMemoryUserToken) return inMemoryUserToken;
  inMemoryUserToken = getStoredValidToken(USER_TOKEN_KEY, USER_EXPIRY_KEY);
  return inMemoryUserToken;
}

export function getClientAdminToken(): string | null {
  if (inMemoryAdminToken) return inMemoryAdminToken;
  inMemoryAdminToken = getStoredValidToken(ADMIN_TOKEN_KEY, ADMIN_EXPIRY_KEY);
  return inMemoryAdminToken;
}

export function getClientPolicyToken(): string | null {
  return inMemoryPolicyToken;
}

import { handleClientMockApi } from './clientFallbackStore';

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { useAdminToken?: boolean } = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('X-Requested-With', 'MegaStore');

  const token = options.useAdminToken ? inMemoryAdminToken || inMemoryUserToken : inMemoryUserToken;
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (inMemoryPolicyToken && !headers.has('X-Policy-Token')) {
    headers.set('X-Policy-Token', inMemoryPolicyToken);
  }

  try {
    const resp = await fetch(path, {
      ...options,
      headers,
      credentials: 'include',
    });

    const contentType = resp.headers.get('content-type') || '';
    // If the static host returned an HTML document (SPA rewrite of /api or Vercel NOT_FOUND) or 404/502/503:
    if (
      contentType.includes('text/html') ||
      resp.status === 404 ||
      resp.status === 502 ||
      resp.status === 503
    ) {
      return await handleClientMockApi<T>(path, options);
    }

    const text = await resp.text();
    let json: unknown = {};
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      return await handleClientMockApi<T>(path, options);
    }

    if (!resp.ok) {
      const errObj = json as { error?: string };
      if (resp.status === 404) {
        return await handleClientMockApi<T>(path, options);
      }
      throw new Error(errObj.error || `Request failed (${resp.status})`);
    }

    return json as T;
  } catch (err: unknown) {
    // If backend is not running or network request fails (e.g. deployed statically on Vercel/GitHub Pages):
    return await handleClientMockApi<T>(path, options);
  }
}

