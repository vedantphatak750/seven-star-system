// Token is kept strictly in JS memory, never in localStorage or sessionStorage
let currentIdToken: string | null = null;
let tokenRefresher: (() => Promise<string | null>) | null = null;

export function setAuthToken(token: string | null, refresher?: () => Promise<string | null>) {
  currentIdToken = token;
  if (refresher) {
    tokenRefresher = refresher;
  }
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  let token = currentIdToken;
  if (!token && tokenRefresher) {
    token = await tokenRefresher();
    currentIdToken = token;
  }

  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let res = await fetch(path, { ...options, headers });

  if (res.status === 401 && tokenRefresher) {
    const freshToken = await tokenRefresher();
    if (freshToken) {
      currentIdToken = freshToken;
      headers.set('Authorization', `Bearer ${freshToken}`);
      res = await fetch(path, { ...options, headers });
    }
  }

  const text = await res.text();
  let data: any = {};
  let parseFailed = false;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    parseFailed = true;
    data = { error: 'Received an unexpected non-JSON response from server.' };
  }

  if (!res.ok || parseFailed) {
    const err = new Error(data?.error || `Request failed (${res.status})`) as Error & {
      status?: number;
      code?: string;
    };
    err.status = res.status;
    err.code = data?.code;
    throw err;
  }

  return data as T;
}
