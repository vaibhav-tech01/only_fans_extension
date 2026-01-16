/* global BackendConfig, BackendApi, PayloadTransformers */

importScripts('../utils/backendConfig.js', '../utils/backendApi.js', '../utils/payloadTransformers.js');

const DEV_MODE = false;

// Keep these urls in sync with content/page-urls.js
const PAGE_URLS = {
  EARNINGS: 'https://onlyfans.com/my/statements/earnings',
  MESSAGES: 'https://onlyfans.com/my/chats/',
  FANS: 'https://onlyfans.com/my/collections/user-lists/subscribers/active',
  ANALYTICS: 'https://onlyfans.com/my/stats',
  BASE: 'https://onlyfans.com'
};

console.log('Service worker started');

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    handleFirstInstall();
  }
});

async function handleFirstInstall() {
  await chrome.storage.local.set({
    installed: true,
    installedAt: Date.now(),
    syncEnabled: true
  });
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  switch (message.type) {
    case 'SYNC_NOW':
      handleManualSync()
        .then(() => sendResponse({ success: true }))
        .catch(error => sendResponse({ success: false, error: error.message }));
      return true; // Keep channel open
      
    case 'GET_STATUS':
      getStatus()
        .then(status => sendResponse(status))
        .catch(error => sendResponse({ error: error.message }));
      return true;
      
    case 'SCRAPED_DATA':
      handleScrapedData(message.data)
        .then(() => sendResponse({ success: true }))
        .catch(error => sendResponse({ success: false, error: error.message }));
      return true;

    case 'BACKEND_GET_CONFIG':
      BackendConfig.getBackendConfig()
        .then((cfg) => sendResponse({ success: true, config: { ...cfg, apiKey: cfg.apiKey ? '***' : '' } }))
        .catch((e) => sendResponse({ success: false, error: e.message }));
      return true;

    case 'BACKEND_SET_CONFIG':
      BackendConfig.setBackendConfig(message.config || {})
        .then(() => sendResponse({ success: true }))
        .catch((e) => sendResponse({ success: false, error: e.message }));
      return true;

    case 'BACKEND_AUTH':
      BackendApi.authWithBackend()
        .then((r) => sendResponse({ success: true, auth: { expiresAt: r.expiresAt, user: r.user } }))
        .catch((e) => sendResponse({ success: false, error: e.message, details: e.body }));
      return true;

    case 'BACKEND_LOGOUT':
      BackendConfig.clearBackendAuth()
        .then(() => sendResponse({ success: true }))
        .catch((e) => sendResponse({ success: false, error: e.message }));
      return true;

    case 'BACKEND_PING':
      BackendApi.pingBackend()
        .then((r) => sendResponse({ success: true, data: r }))
        .catch((e) => sendResponse({ success: false, error: e.message }));
      return true;
      
    default:
      // Ignore unknown messages (avoid double sendResponse when multiple listeners exist)
      return false;
  }
});

async function handleManualSync() {
  try {
    let tabs = await chrome.tabs.query({ url: 'https://onlyfans.com/*' });
    let tabId;
    
    // Store all scraped data for aggregation
    const aggregatedData = {
      earnings: null,
      messages: null,
      fans: null,
      analytics: null
    };
    
    if (tabs.length === 0) {
      console.log('No OnlyFans tabs found, creating new tab...');
      const newTab = await chrome.tabs.create({ 
        url: PAGE_URLS.EARNINGS,
        active: false
      });
      tabId = newTab.id;
      await new Promise(resolve => setTimeout(resolve, 3000));
    } else {
      tabId = tabs[0].id;
      console.log('Using existing tab:', tabId);
    }
    
    console.log('Scraping fans...');
    await chrome.tabs.update(tabId, { 
      url: PAGE_URLS.FANS,
      active: false
    });
    await new Promise(resolve => setTimeout(resolve, 3000));
    
    const fansResponse = await chrome.tabs.sendMessage(tabId, {
      action: 'scrapeFans'
    });
    
    if (fansResponse && fansResponse.success) {
      console.log('Fans scrape completed');
      aggregatedData.fans = fansResponse.data;
    } else {
      console.warn('Fans scrape failed:', fansResponse?.error);
    }
    
    console.log('Scraping messages (chat list + conversations)...');
    await chrome.tabs.update(tabId, {
      url: PAGE_URLS.MESSAGES,
      active: false
    });
    await new Promise(resolve => setTimeout(resolve, 3000));

    const chatListResponse = await chrome.tabs.sendMessage(tabId, {
      action: 'scrapeMessageChatList'
    });

    let messageRecords = [];
    if (chatListResponse && chatListResponse.success) {
      const chats = chatListResponse.data?.payload || [];
      console.log(`Chat list scraped: ${chats.length} chats`);

      // Limit to avoid extremely long sync runs.
      const maxChats = 20;
      for (const chat of chats.slice(0, maxChats)) {
        if (!chat?.chatUrl || !chat?.fanOfId) continue;

        try {
          await chrome.tabs.update(tabId, { url: chat.chatUrl, active: false });
          await new Promise(resolve => setTimeout(resolve, 2500));

          const convResp = await chrome.tabs.sendMessage(tabId, {
            action: 'scrapeConversationMessages',
            fanOfId: chat.fanOfId,
            limit: 50
          });

          if (convResp?.success) {
            const msgs = convResp.data?.payload || [];
            messageRecords = messageRecords.concat(msgs);
            console.log(`Conversation ${chat.fanOfId}: +${msgs.length} messages`);
          } else {
            console.warn(`Conversation scrape failed for fanOfId=${chat.fanOfId}:`, convResp?.error);
          }
        } catch (e) {
          console.warn(`Conversation scrape error for fanOfId=${chat.fanOfId}:`, e.message);
        }
      }

      // Deduplicate by ofMessageId
      const seen = new Set();
      messageRecords = messageRecords.filter((m) => {
        const id = m?.ofMessageId;
        if (!id || seen.has(id)) return false;
        seen.add(id);
        return true;
      });

      aggregatedData.messages = {
        type: 'messages',
        payload: messageRecords,
        scrapedAt: Date.now()
      };
      console.log(`Messages scrape completed: ${messageRecords.length} records`);
    } else {
      console.warn('Messages chat list scrape failed:', chatListResponse?.error);
    }
    
    console.log('Scraping earnings...');
    await chrome.tabs.update(tabId, { 
      url: PAGE_URLS.EARNINGS,
      active: false
    });
    await new Promise(resolve => setTimeout(resolve, 3000));
    
    const earningsResponse = await chrome.tabs.sendMessage(tabId, {
      action: 'scrapeEarnings'
    });
    
    if (earningsResponse && earningsResponse.success) {
      console.log('Earnings scrape completed');
      aggregatedData.earnings = earningsResponse.data;
    } else {
      console.warn('Earnings scrape failed:', earningsResponse?.error);
    }
    
    console.log('Scraping analytics...');
    await chrome.tabs.update(tabId, { 
      url: PAGE_URLS.ANALYTICS,
      active: false
    });
    await new Promise(resolve => setTimeout(resolve, 3000));
    
    const analyticsResponse = await chrome.tabs.sendMessage(tabId, {
      action: 'scrapeAnalytics'
    });
    
    if (analyticsResponse && analyticsResponse.success) {
      console.log('Analytics scrape completed');
      aggregatedData.analytics = analyticsResponse.data;
    } else {
      console.warn('Analytics scrape failed:', analyticsResponse?.error);
    }
    
    // Send aggregated data to backend (real API calls)
    await sendAggregatedDataToBackend(aggregatedData);
    
    await chrome.storage.local.set({
      lastSync: Date.now(),
      lastSyncData: aggregatedData
    });
    
    console.log('Sync completed');
    
  } catch (error) {
    console.error('Sync failed:', error);
    throw error;
  }
}

async function getStatus() {
  const data = await chrome.storage.local.get([
    'installed',
    'installedAt',
    'syncEnabled',
    'lastSync',
    'of_session_data'
  ]);
  
  return {
    installed: data.installed || false,
    installedAt: data.installedAt || null,
    syncEnabled: data.syncEnabled !== false,
    lastSync: data.lastSync || null,
    authenticated: !!data.of_session_data
  };
}

async function sendAggregatedDataToBackend(aggregatedData) {
  console.log('Preparing to send scraped data to backend /api/extension/sync');
  
  try {
    const cfg = await BackendConfig.getBackendConfig();
    console.log('Backend target:', cfg.apiBaseUrl);

    // Transform payloads to match backend Zod schema exactly
    const fansPayload = aggregatedData.fans?.payload ? PayloadTransformers.transformFans(aggregatedData.fans.payload) : null;
    const messagesPayload = aggregatedData.messages?.payload
      ? PayloadTransformers.transformMessages(aggregatedData.messages.payload)
      : null;
    const earningsPayload = aggregatedData.earnings?.payload ? PayloadTransformers.transformEarnings(aggregatedData.earnings.payload) : null;
    const analyticsPayload = aggregatedData.analytics?.payload ? PayloadTransformers.transformAnalytics(aggregatedData.analytics.payload) : null;

    const results = {};

    if (fansPayload && fansPayload.length) {
      results.fans = await BackendApi.syncToBackend('fans', fansPayload, aggregatedData.fans?.scrapedAt);
      console.log('[Backend] /sync fans OK:', results.fans);
    }

    if (messagesPayload && messagesPayload.length) {
      results.messages = await BackendApi.syncToBackend('messages', messagesPayload, aggregatedData.messages?.scrapedAt);
      console.log('[Backend] /sync messages OK:', results.messages);
    }

    if (earningsPayload && Object.keys(earningsPayload).length) {
      results.earnings = await BackendApi.syncToBackend('earnings', earningsPayload, aggregatedData.earnings?.scrapedAt);
      console.log('[Backend] /sync earnings OK:', results.earnings);
    }

    if (analyticsPayload && Object.keys(analyticsPayload).length) {
      results.analytics = await BackendApi.syncToBackend('analytics', analyticsPayload, aggregatedData.analytics?.scrapedAt);
      console.log('[Backend] /sync analytics OK:', results.analytics);
    }
    
    // Store last sync time
    await chrome.storage.local.set({
      lastSync: Date.now(),
      lastSyncResult: 'success',
      lastBackendSync: Date.now()
    });
    
    console.log('Sync completed successfully');
    
    return { success: true, results };
    
  } catch (error) {
    console.error('Sync failed:', error);
    
    await chrome.storage.local.set({
      lastSyncResult: 'error',
      lastSyncError: error.message
    });
    
    return { success: false, error: error.message };
  }
}

/**
 * Handle scraped data from content scripts
 */
async function handleScrapedData(data) {
  console.log('Received scraped data:', data.type);
  
  try {
    // Store locally
    const storageKey = `scraped_${data.type}`;
    await chrome.storage.local.set({
      [storageKey]: data,
      [`${storageKey}_at`]: Date.now()
    });
    
    console.log(`Stored ${data.type} data locally`);
    
    return { success: true };
    
  } catch (error) {
    console.error('Failed to handle scraped data:', error);
    throw error;
  }
}

function setupPeriodicSync() {
  chrome.alarms.create('periodicSync', { periodInMinutes: 15 });
  console.log('Automatic sync enabled: every 15 minutes');
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'periodicSync') {
    console.log('Auto-sync triggered');
    handleManualSync().catch(error => {
      console.error('Auto-sync failed:', error);
    });
  }
});

setupPeriodicSync();

console.log('Service worker ready');
