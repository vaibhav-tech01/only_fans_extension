const DEFAULT_API_BASE_URL = 'http://localhost:3000';

const STORAGE_KEYS = {
  apiBaseUrl: 'backend_api_base_url',
  userId: 'backend_user_id',
  apiKey: 'backend_api_key',
  jwtToken: 'backend_jwt_token',
  jwtExpiresAt: 'backend_jwt_expires_at',
  lastAuthAt: 'backend_last_auth_at',
};

async function getBackendConfig() {
  const data = await chrome.storage.local.get([
    STORAGE_KEYS.apiBaseUrl,
    STORAGE_KEYS.userId,
    STORAGE_KEYS.apiKey,
    STORAGE_KEYS.jwtToken,
    STORAGE_KEYS.jwtExpiresAt,
    STORAGE_KEYS.lastAuthAt,
  ]);

  return {
    apiBaseUrl: data[STORAGE_KEYS.apiBaseUrl] || DEFAULT_API_BASE_URL,
    userId: data[STORAGE_KEYS.userId] || '',
    apiKey: data[STORAGE_KEYS.apiKey] || '',
    jwtToken: data[STORAGE_KEYS.jwtToken] || '',
    jwtExpiresAt: data[STORAGE_KEYS.jwtExpiresAt] || '',
    lastAuthAt: data[STORAGE_KEYS.lastAuthAt] || null,
  };
}

async function setBackendConfig(partial) {
  const update = {};
  if (typeof partial.apiBaseUrl === 'string') update[STORAGE_KEYS.apiBaseUrl] = partial.apiBaseUrl;
  if (typeof partial.userId === 'string') update[STORAGE_KEYS.userId] = partial.userId;
  if (typeof partial.apiKey === 'string') update[STORAGE_KEYS.apiKey] = partial.apiKey;
  await chrome.storage.local.set(update);
}

async function setBackendAuth(token, expiresAt) {
  await chrome.storage.local.set({
    [STORAGE_KEYS.jwtToken]: token,
    [STORAGE_KEYS.jwtExpiresAt]: expiresAt || '',
    [STORAGE_KEYS.lastAuthAt]: Date.now(),
  });
}

async function clearBackendAuth() {
  await chrome.storage.local.remove([
    STORAGE_KEYS.jwtToken,
    STORAGE_KEYS.jwtExpiresAt,
    STORAGE_KEYS.lastAuthAt,
  ]);
}

function isJwtExpired(expiresAt) {
  if (!expiresAt) return true;
  const expMs = Date.parse(expiresAt);
  if (!Number.isFinite(expMs)) return true;
  // refresh a bit early
  return expMs - Date.now() < 60_000;
}

// MV3 global export
if (typeof self !== 'undefined') {
  self.BackendConfig = {
    DEFAULT_API_BASE_URL,
    STORAGE_KEYS,
    getBackendConfig,
    setBackendConfig,
    setBackendAuth,
    clearBackendAuth,
    isJwtExpired,
  };
}

