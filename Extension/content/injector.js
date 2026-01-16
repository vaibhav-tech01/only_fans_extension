/**
 * Injector Script - Runs on OnlyFans pages and call scrapers
 * Safely reads user data from localStorage/sessionStorage
 */

console.log(' Script loaded on:', window.location.href);

// Listen for messages from extension
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log(' Received message:', message.action);
  
  if (message.action === 'validateSession') {
    validateSession()
      .then(result => {
        console.log(' Validation result:', result.success);
        sendResponse(result);
      })
      .catch(error => {
        console.error(' Validation error:', error);
        sendResponse({ 
          success: false, 
          error: error.message 
        });
      });
    return true; // Keep channel open for a response
  }
  
  if (message.action === 'scrapeEarnings') {
    scrapeEarnings()
      .then(result => {
        console.log(' Earnings scrape completed');
        sendResponse(result);
      })
      .catch(error => {
        console.error(' Earnings scrape error:', error);
        sendResponse({ 
          success: false, 
          error: error.message 
        });
      });
    return true;
  }
  
  if (message.action === 'scrapeMessages') {
    scrapeMessages()
      .then(result => {
        console.log(' Messages scrape completed');
        sendResponse(result);
      })
      .catch(error => {
        console.error(' Messages scrape error:', error);
        sendResponse({ 
          success: false, 
          error: error.message 
        });
      });
    return true;
  }

  if (message.action === 'scrapeMessageChatList') {
    scrapeMessageChatList()
      .then(result => {
        console.log(' Message chat list scrape completed');
        sendResponse(result);
      })
      .catch(error => {
        console.error(' Message chat list scrape error:', error);
        sendResponse({
          success: false,
          error: error.message
        });
      });
    return true;
  }

  if (message.action === 'scrapeConversationMessages') {
    scrapeConversationMessages(message.fanOfId, message.limit)
      .then(result => {
        console.log(' Conversation messages scrape completed');
        sendResponse(result);
      })
      .catch(error => {
        console.error(' Conversation messages scrape error:', error);
        sendResponse({
          success: false,
          error: error.message
        });
      });
    return true;
  }
  
  if (message.action === 'scrapeFans') {
    scrapeFans()
      .then(result => {
        console.log(' Fans scrape completed');
        sendResponse(result);
      })
      .catch(error => {
        console.error(' Fans scrape error:', error);
        sendResponse({ 
          success: false, 
          error: error.message 
        });
      });
    return true;
  }
  
  if (message.action === 'scrapeAnalytics') {
    scrapeAnalytics()
      .then(result => {
        console.log(' Analytics scrape completed');
        sendResponse(result);
      })
      .catch(error => {
        console.error(' Analytics scrape error:', error);
        sendResponse({ 
          success: false, 
          error: error.message 
        });
      });
    return true;
  }
  
  if (message.action === 'ping') {
    sendResponse({ success: true, message: 'Content script ready' });
    return true;
  }
});

/**
 * Validate session by reading page data
 */
async function validateSession() {
  try {
    console.log(' Validating session...');
    
    // Method 1: Check localStorage.initObject
    try {
      const initObject = localStorage.getItem('initObject');
      if (initObject) {
        const parsed = JSON.parse(initObject);
        console.log(' Found initObject with keys:', Object.keys(parsed));
        
        // initObject can be nested in a 'value' property
        const initData = parsed.value || parsed;
        
        // Try various possible locations for user data
        let userData = initData.me || initData.user || initData.auth?.user;
        
        if (userData && userData.id) {
          console.log(' Found user data in initObject');
          console.log(' userData.id:', userData.id);
          console.log(' userData.username:', userData.username);
          console.log(' userData.name:', userData.name);
          
          return {
            success: true,
            userData: {
              id: userData.id.toString(),
              userId: userData.id.toString(),
              username: userData.username || null,
              name: userData.name || userData.username || 'Unknown',
              email: userData.email,
              validatedAt: Date.now(),
              method: 'initObject'
            }
          };
        }
      }
    } catch (e) {
      console.log(' Could not parse initObject:', e.message);
    }
    
    // Method 2: Check sessionStorage.vuexSession
    try {
      const vuexSession = sessionStorage.getItem('vuexSession');
      if (vuexSession) {
        const parsed = JSON.parse(vuexSession);
        console.log(' Found vuexSession with keys:', Object.keys(parsed));
        
        if (parsed.user && parsed.user.id) {
          console.log(' Found user data in vuexSession');
          console.log(' parsed.user.id:', parsed.user.id);
          console.log(' parsed.user.username:', parsed.user.username);
          console.log(' parsed.user.name:', parsed.user.name);
          
          return {
            success: true,
            userData: {
              id: parsed.user.id.toString(),
              userId: parsed.user.id.toString(),
              username: parsed.user.username || null,
              name: parsed.user.name || parsed.user.username || 'Unknown',
              email: parsed.user.email,
              validatedAt: Date.now(),
              method: 'vuexSession'
            }
          };
        }
      }
    } catch (e) {
      console.log(' Could not parse vuexSession:', e.message);
    }
    
    // Method 3: Fallback - just get user ID from localStorage.user
    const userIdString = localStorage.getItem('user');
    if (userIdString) {
      console.log(' Only found user ID:', userIdString);
      
      return {
        success: true,
        userData: {
          id: userIdString,
          userId: userIdString,
          username: null,
          name: 'Unknown',
          validatedAt: Date.now(),
          method: 'localStorage.user'
        }
      };
    }
    
    // No user data found
    console.log(' No user data found');
    return {
      success: false,
      error: 'No user data found. User may not be logged in.',
      debug: {
        hasLocalStorageUser: !!localStorage.getItem('user'),
        hasInitObject: !!localStorage.getItem('initObject'),
        hasVuexSession: !!sessionStorage.getItem('vuexSession')
      }
    };
    
  } catch (error) {
    console.error(' Validation error:', error);
    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * Scrape earnings data using EarningsScraper
 */
async function scrapeEarnings() {
  try {
    console.log(' Starting earnings scrape...');
    
    const scraper = new EarningsScraper();
    const earningsData = await scraper.scrapeAll();
    
    console.log(' Earnings scraped successfully:', earningsData);
    
    await chrome.runtime.sendMessage({
      type: 'SCRAPED_DATA',
      data: earningsData
    });
    
    return {
      success: true,
      data: earningsData
    };
    
  } catch (error) {
    console.error(' Earnings scrape failed:', error);
    return {
      success: false,
      error: error.message
    };
  }
}

async function scrapeMessages() {
  try {
    console.log(' Starting messages scrape...');
    
    const scraper = new MessageScraper();
    // Legacy action (kept for compatibility) - returns chat list, not per-message records.
    const messagesData = await scraper.scrapeChatList();
    
    console.log(' Messages scraped successfully:', messagesData);
    
    await chrome.runtime.sendMessage({
      type: 'SCRAPED_DATA',
      data: messagesData
    });
    
    return {
      success: true,
      data: messagesData
    };
    
  } catch (error) {
    console.error(' Messages scrape failed:', error);
    return {
      success: false,
      error: error.message
    };
  }
}

async function scrapeMessageChatList() {
  try {
    console.log(' Starting message chat list scrape...');
    const scraper = new MessageScraper();
    const data = await scraper.scrapeChatList();

    await chrome.runtime.sendMessage({
      type: 'SCRAPED_DATA',
      data
    });

    return { success: true, data };
  } catch (error) {
    console.error(' Message chat list scrape failed:', error);
    return { success: false, error: error.message };
  }
}

async function scrapeConversationMessages(fanOfId, limit) {
  try {
    console.log(' Starting conversation messages scrape...', { fanOfId, limit });
    const scraper = new MessageScraper();
    const data = await scraper.scrapeConversationMessages(fanOfId, limit);

    await chrome.runtime.sendMessage({
      type: 'SCRAPED_DATA',
      data
    });

    return { success: true, data };
  } catch (error) {
    console.error(' Conversation messages scrape failed:', error);
    return { success: false, error: error.message };
  }
}

async function scrapeFans() {
  try {
    console.log(' Starting fans scrape...');
    
    const scraper = new FanScraper();
    const fansData = await scraper.scrapeAllFans();
    
    console.log(' Fans scraped successfully:', fansData);
    
    await chrome.runtime.sendMessage({
      type: 'SCRAPED_DATA',
      data: fansData
    });
    
    return {
      success: true,
      data: fansData
    };
    
  } catch (error) {
    console.error(' Fans scrape failed:', error);
    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * Scrape analytics/performance data
 */
async function scrapeAnalytics() {
  try {
    console.log(' Starting analytics scrape...');
    
    const scraper = new AnalyticsScraper();
    const analyticsData = await scraper.scrapeAnalytics();
    
    console.log(' Analytics scraped successfully:', analyticsData);
    
    await chrome.runtime.sendMessage({
      type: 'SCRAPED_DATA',
      data: analyticsData
    });
    
    return {
      success: true,
      data: analyticsData
    };
    
  } catch (error) {
    console.error(' Analytics scrape failed:', error);
    return {
      success: false,
      error: error.message
    };
  }
}

console.log(' Ready and listening for messages');
