const USER_TOKEN_KEY = 'ms_user_token_mem';
const ADMIN_TOKEN_KEY = 'ms_admin_token_mem';
const POLICY_TOKEN_KEY = 'ms_policy_token_mem';

let inMemoryUserToken: string | null = sessionStorage.getItem(USER_TOKEN_KEY);
let inMemoryAdminToken: string | null = sessionStorage.getItem(ADMIN_TOKEN_KEY);
let inMemoryPolicyToken: string | null = sessionStorage.getItem(POLICY_TOKEN_KEY);

export function setClientUserToken(token: string | null): void {
  inMemoryUserToken = token;
  if (token) {
    sessionStorage.setItem(USER_TOKEN_KEY, token);
  } else {
    sessionStorage.removeItem(USER_TOKEN_KEY);
  }
}

export function setClientAdminToken(token: string | null): void {
  inMemoryAdminToken = token;
  if (token) {
    sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
  } else {
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
  }
}

export function setClientPolicyToken(token: string | null): void {
  inMemoryPolicyToken = token;
  if (token) {
    sessionStorage.setItem(POLICY_TOKEN_KEY, token);
  } else {
    sessionStorage.removeItem(POLICY_TOKEN_KEY);
  }
}

export function getClientUserToken(): string | null {
  return inMemoryUserToken;
}

export function getClientAdminToken(): string | null {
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

