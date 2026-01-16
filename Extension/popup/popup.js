let authManager;

document.addEventListener('DOMContentLoaded', async () => {
  authManager = new AuthManager();
  await loadStatus();
  setupEventListeners();
});

function setupEventListeners() {
  document.getElementById('sync-now').addEventListener('click', handleSyncNow);
  document.getElementById('backend-connect').addEventListener('click', handleBackendConnect);
  document.getElementById('backend-logout').addEventListener('click', handleBackendLogout);
  document.getElementById('backend-ping').addEventListener('click', handleBackendPing);
}

async function handleSyncNow() {
  const btn = document.getElementById('sync-now');
  const btnText = btn.querySelector('span:last-child');
  const originalText = btnText.textContent;
  
  btn.disabled = true;
  btnText.textContent = 'Fetching...';
  
  try {
    const isAuth = await authManager.checkAuthentication();
    
    if (!isAuth) {
      btnText.textContent = 'Not Connected';
      setTimeout(() => {
        btnText.textContent = originalText;
        btn.disabled = false;
      }, 2000);
      return;
    }
    
    const response = await chrome.runtime.sendMessage({ type: 'SYNC_NOW' });
    
    if (response && response.success) {
      btnText.textContent = 'Complete!';
      await loadStatus();
      
      setTimeout(() => {
        btnText.textContent = originalText;
        btn.disabled = false;
      }, 2000);
    } else {
      throw new Error(response?.error || 'Sync failed');
    }
    
  } catch (error) {
    let errorMsg = 'Failed';
    if (error.message) {
      if (error.message.includes('Backend')) {
        errorMsg = 'Backend Error';
      } else if (error.message.includes('network')) {
        errorMsg = 'Network Error';
      } else {
        errorMsg = 'Sync Failed';
      }
    }
    
    btnText.textContent = errorMsg;
    updateStatusMessage('error', error.message || 'Unknown error');
    
    setTimeout(() => {
      btnText.textContent = originalText;
      btn.disabled = false;
    }, 3000);
  }
}

function updateStatusMessage(type, message) {
  const statusDiv = document.getElementById('status');
  if (!statusDiv) return;
  
  const messageEl = document.createElement('div');
  messageEl.className = `status-message status-${type}`;
  messageEl.textContent = message;
  messageEl.style.padding = '8px';
  messageEl.style.marginTop = '8px';
  messageEl.style.borderRadius = '4px';
  messageEl.style.fontSize = '12px';
  
  if (type === 'error') {
    messageEl.style.backgroundColor = '#fee';
    messageEl.style.color = '#c00';
  } else if (type === 'success') {
    messageEl.style.backgroundColor = '#efe';
    messageEl.style.color = '#080';
  } else {
    messageEl.style.backgroundColor = '#ffc';
    messageEl.style.color = '#880';
  }
  
  // Remove old messages
  const oldMessages = statusDiv.querySelectorAll('.status-message');
  oldMessages.forEach(el => el.remove());
  
  statusDiv.appendChild(messageEl);
  
  // Auto-remove after 5 seconds
  setTimeout(() => {
    messageEl.remove();
  }, 5000);
}

async function loadStatus() {
  try {
    const data = await chrome.storage.local.get([
      'lastSync',
      'syncEnabled',
      'lastBackendSync',
      'lastSyncResult',
      'lastSyncError'
    ]);
    
    const isAuth = await authManager.checkAuthentication();
    await loadBackendStatus();
    
    if (isAuth) {
      const session = await chrome.storage.local.get(['of_session_data']);
      const sessionData = session.of_session_data;
      
      setStatus('Connected', true);
      setUserId(sessionData?.username || sessionData?.id || null);
      
      if (data.lastSync) {
        const lastSyncTime = formatTimeSince(data.lastSync);
        setLastSync(lastSyncTime);
      } else {
        setLastSync('Never');
      }
      
      if (data.lastSyncResult === 'error' && data.lastSyncError) {
        updateStatusMessage('error', `Error: ${data.lastSyncError}`);
      }
    } else {
      setStatus('Not Connected', false);
      setUserId(null);
      setLastSync('Never');
    }
    
  } catch (error) {
    console.error('[Popup] Failed to load status:', error);
    setStatus('Error', false);
    setUserId(null);
    setLastSync('—');
  }
}

async function loadBackendStatus() {
  try {
    const cfgResp = await chrome.runtime.sendMessage({ type: 'BACKEND_GET_CONFIG' });
    if (!cfgResp?.success) {
      setBackendStatus('Error', false);
      return;
    }

    const cfg = cfgResp.config || {};
    const urlEl = document.getElementById('backend-url');
    const userEl = document.getElementById('backend-user-id');
    const keyEl = document.getElementById('backend-api-key');

    if (urlEl) urlEl.value = cfg.apiBaseUrl || '';
    if (userEl) userEl.value = cfg.userId || '';

    // Do not reveal stored key; just hint it's stored.
    if (keyEl) {
      if (cfg.apiKey === '***') {
        keyEl.value = '';
        keyEl.placeholder = 'Stored (leave blank to keep)';
      } else {
        keyEl.value = '';
      }
    }

    // Determine auth state by checking if we can ping (best-effort)
    if (!cfg.userId || !cfg.apiBaseUrl) {
      setBackendStatus('Not configured', false);
      return;
    }

    setBackendStatus('Configured', true);
  } catch (e) {
    setBackendStatus('Error', false);
  }
}

function setBackendStatus(text, ok) {
  const el = document.getElementById('backend-status');
  if (!el) return;
  el.textContent = text;
  el.className = 'status-value ' + (ok ? 'connected' : 'disconnected');
}

async function handleBackendConnect() {
  const url = document.getElementById('backend-url')?.value?.trim();
  const userId = document.getElementById('backend-user-id')?.value?.trim();
  const apiKey = document.getElementById('backend-api-key')?.value?.trim();

  const config = {};
  if (url) config.apiBaseUrl = url;
  if (userId) config.userId = userId;
  if (apiKey) config.apiKey = apiKey; // optional; leaving blank keeps stored key

  try {
    const saveResp = await chrome.runtime.sendMessage({ type: 'BACKEND_SET_CONFIG', config });
    if (!saveResp?.success) throw new Error(saveResp?.error || 'Failed to save backend config');

    const authResp = await chrome.runtime.sendMessage({ type: 'BACKEND_AUTH' });
    if (!authResp?.success) throw new Error(authResp?.error || 'Backend auth failed');

    setBackendStatus('Connected', true);
    updateStatusMessage('success', 'Backend connected');
    await loadBackendStatus();
  } catch (e) {
    setBackendStatus('Auth failed', false);
    updateStatusMessage('error', e.message);
  }
}

async function handleBackendLogout() {
  try {
    const r = await chrome.runtime.sendMessage({ type: 'BACKEND_LOGOUT' });
    if (!r?.success) throw new Error(r?.error || 'Logout failed');
    setBackendStatus('Logged out', false);
    updateStatusMessage('success', 'Backend token cleared');
  } catch (e) {
    updateStatusMessage('error', e.message);
  }
}

async function handleBackendPing() {
  try {
    const r = await chrome.runtime.sendMessage({ type: 'BACKEND_PING' });
    if (!r?.success) throw new Error(r?.error || 'Ping failed');
    updateStatusMessage('success', 'Backend ping OK');
  } catch (e) {
    updateStatusMessage('error', e.message);
  }
}

/**
 * Update status display
 */
function setStatus(text, isConnected) {
  const statusEl = document.getElementById('status');
  statusEl.textContent = text;
  statusEl.className = 'status-value ' + (isConnected ? 'connected' : 'disconnected');
}

/**
 * Update user ID display
 */
function setUserId(userId) {
  const usernameItem = document.getElementById('username-item');
  const userIdEl = document.getElementById('user-id');
  
  if (userId && userId !== '—') {
    userIdEl.textContent = userId;
    usernameItem.style.display = 'flex';
  } else {
    usernameItem.style.display = 'none';
  }
}

/**
 * Update last sync display
 */
function setLastSync(text) {
  document.getElementById('last-sync').textContent = text;
}

/**
 * Format milliseconds to relative time string
 */
function formatTimeSince(timestamp) {
  if (!timestamp) return 'Never';
  
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  
  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}
