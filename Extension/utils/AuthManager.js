/**
 * Production Authentication Manager
 * Handles session detection and validation for OnlyFans
 */

class AuthManager {
  constructor() {
    // Fallback logger if Logger utility not available
    this.logger = (typeof Logger !== 'undefined' && Logger.getInstance) 
      ? Logger.getInstance() 
      : { 
          info: (...args) => console.log('[AuthManager]', ...args),
          warn: (...args) => console.warn('[AuthManager]', ...args),
          error: (...args) => console.error('[AuthManager]', ...args)
        };
    
    this.isAuthenticated = false;
    this.sessionData = null;
  }

  /**
   * Check if user is authenticated
   * @returns {Promise<boolean>}
   */
  async checkAuthentication() {
    const context = 'AuthManager.checkAuthentication';
    
    try {
      this.logger.info(context, 'Checking authentication status');
      
      // Check if chrome.tabs API is available
      if (!chrome || !chrome.tabs) {
        this.logger.error(context, 'chrome.tabs API not available');
        return false;
      }
      
      // Find OnlyFans tab
      const tabs = await chrome.tabs.query({ url: 'https://onlyfans.com/*' });
      
      if (tabs.length === 0) {
        this.logger.warn(context, 'No OnlyFans tabs found');
        return false;
      }
      
      const ofTab = tabs[0];
      this.logger.info(context, `Found OnlyFans tab: ${ofTab.id}`);
      
      // Run injector if needed
      try {
        await chrome.scripting.executeScript({
          target: { tabId: ofTab.id },
          files: ['content/injector.js']
        });
        this.logger.info(context, 'Injector script injected');
      } catch (error) {
        // Script may already be injected
        this.logger.info(context, 'Injector script already present');
      }
      
      // Request session validation from content script
      const response = await chrome.tabs.sendMessage(ofTab.id, {
        action: 'validateSession'
      });
      
      if (response && response.success && response.userData) {
        this.sessionData = response.userData;
        this.isAuthenticated = true;
        
        // Store session data
        await this._storeSession();
        
        this.logger.info(context, 'Authentication successful');
        return true;
      } else {
        this.logger.warn(context, 'Authentication failed:', response?.error);
        return false;
      }
      
    } catch (error) {
      this.logger.error(context, 'Authentication check failed:', error);
      return false;
    }
  }

  /**
   * Get stored session data
   * @returns {Promise<Object|null>}
   */
  async getSession() {
    try {
      if (!chrome || !chrome.storage) {
        this.logger.error('getSession', 'chrome.storage API not available');
        return null;
      }
      
      const data = await chrome.storage.local.get([
        'of_session_data',
        'of_session_validated_at'
      ]);
      
      if (data.of_session_data) {
        // Check if session is fresh (less than 1 hour)
        const age = Date.now() - (data.of_session_validated_at || 0);
        const maxAge = 60 * 60 * 1000;
        
        if (age > maxAge) {
          this.logger.warn('getSession', 'Session data is stale, needs revalidation');
        }
        
        return data.of_session_data;
      }
      
      return null;
      
    } catch (error) {
      this.logger.error('getSession', 'Failed to get session:', error);
      return null;
    }
  }

  /**
   * Clear session data
   */
  async clearSession() {
    try {
      if (!chrome || !chrome.storage) {
        this.logger.error('clearSession', 'chrome.storage API not available');
        return;
      }
      
      await chrome.storage.local.remove([
        'of_session_data',
        'of_session_validated_at'
      ]);
      
      this.isAuthenticated = false;
      this.sessionData = null;
      
      this.logger.info('clearSession', 'Session cleared');
      
    } catch (error) {
      this.logger.error('clearSession', 'Failed to clear session:', error);
    }
  }

  /**
   * Get authentication status
   * @returns {Object}
   */
  getStatus() {
    return {
      isAuthenticated: this.isAuthenticated,
      hasSession: !!this.sessionData,
      userId: this.sessionData?.id || null,
      username: this.sessionData?.username || null,
      validatedAt: this.sessionData?.validatedAt || null
    };
  }

  /**
   * Store session data
   * @private
   */
  async _storeSession() {
    try {
      if (!chrome || !chrome.storage) {
        this.logger.error('_storeSession', 'chrome.storage API not available');
        return;
      }
      
      await chrome.storage.local.set({
        'of_session_data': this.sessionData,
        'of_session_validated_at': Date.now()
      });
      
      this.logger.info('_storeSession', 'Session data stored');
      
    } catch (error) {
      this.logger.error('_storeSession', 'Failed to store session:', error);
    }
  }
}

// Make available globally
if (typeof window !== 'undefined') {
  window.AuthManager = AuthManager;
}
