/* global BackendConfig */

function normalizeBaseUrl(url) {
  const trimmed = String(url || '').trim().replace(/\/+$/, '');
  return trimmed || BackendConfig.DEFAULT_API_BASE_URL;
}

async function backendFetch(path, options = {}) {
  const cfg = await BackendConfig.getBackendConfig();
  const baseUrl = normalizeBaseUrl(cfg.apiBaseUrl);
  const url = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;

  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  const res = await fetch(url, {
    ...options,
    headers,
  });

  let json = null;
  try {
    json = await res.json();
  } catch (e) {
    // ignore
  }

  if (!res.ok) {
    const msg = json?.error || `HTTP ${res.status}`;
    const err = new Error(msg);
    err.status = res.status;
    err.body = json;
    throw err;
  }

  return json;
}

async function authWithBackend() {
  const cfg = await BackendConfig.getBackendConfig();
  const userId = String(cfg.userId || '').trim();
  const apiKey = String(cfg.apiKey || '').trim();
  if (!userId || !apiKey) {
    throw new Error('Backend userId/apiKey not configured');
  }

  const data = await backendFetch('/api/extension/auth', {
    method: 'POST',
    body: JSON.stringify({ userId, apiKey }),
  });

  if (!data?.token) {
    throw new Error('Backend auth did not return token');
  }

  await BackendConfig.setBackendAuth(data.token, data.expiresAt);
  return data;
}

async function getValidToken() {
  const cfg = await BackendConfig.getBackendConfig();
  if (cfg.jwtToken && !BackendConfig.isJwtExpired(cfg.jwtExpiresAt)) {
    return cfg.jwtToken;
  }

  const authRes = await authWithBackend();
  return authRes.token;
}

async function syncToBackend(type, payload, scrapedAt) {
  const token = await getValidToken();
  return await backendFetch('/api/extension/sync', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      type,
      payload,
      scrapedAt: scrapedAt ?? Date.now(),
    }),
  });
}

async function pingBackend() {
  return await backendFetch('/api/extension/ping', { method: 'GET' });
}

// MV3 global export
if (typeof self !== 'undefined') {
  self.BackendApi = {
    normalizeBaseUrl,
    backendFetch,
    authWithBackend,
    getValidToken,
    syncToBackend,
    pingBackend,
  };
}

