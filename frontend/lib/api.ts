const BACKEND = "http://127.0.0.1:8000";

let _refreshPromise: Promise<boolean> | null = null;
let _lastRefreshAt = 0;

export function authHeaders(): Record<string, string> {
  const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function handleUnauthorized() {
  localStorage.removeItem("access_token");
  localStorage.removeItem("refresh_token");
  localStorage.removeItem("user");
  window.location.href = "/";
}

export async function tryRefreshToken(): Promise<boolean> {
  if (Date.now() - _lastRefreshAt < 10_000) {
    return localStorage.getItem("access_token") !== null;
  }
  if (_refreshPromise) return _refreshPromise;
  _refreshPromise = (async () => {
    const refresh = localStorage.getItem("refresh_token");
    if (!refresh) return false;
    try {
      const res = await fetch(`${BACKEND}/api/token/refresh/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh }),
      });
      if (!res.ok) return false;
      const data = await res.json();
      localStorage.setItem("access_token", data.access);
      if (data.refresh) localStorage.setItem("refresh_token", data.refresh);
      _lastRefreshAt = Date.now();
      return true;
    } catch {
      return false;
    }
  })();
  try {
    return await _refreshPromise;
  } finally {
    _refreshPromise = null;
  }
}

/**
 * Authenticated fetch with automatic token refresh on 401.
 * Pass redirect=false to skip the logout redirect on permanent auth failure.
 */
export async function apiFetch(
  url: string,
  options?: RequestInit,
  { redirect = true } = {},
): Promise<Response> {
  let res = await fetch(url, {
    ...options,
    headers: { ...authHeaders(), ...(options?.headers || {}) },
  });
  if (res.status === 401) {
    const refreshed = await tryRefreshToken();
    if (refreshed) {
      res = await fetch(url, {
        ...options,
        headers: { ...authHeaders(), ...(options?.headers || {}) },
      });
      if (res.status !== 401) return res;
    }
    if (redirect) handleUnauthorized();
  }
  return res;
}
