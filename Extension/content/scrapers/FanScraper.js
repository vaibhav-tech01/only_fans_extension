class FanScraper {
  constructor() {
    this.maxRetries = 10;
    this.retryDelay = 1000;
  }

  async scrapeAllFans() {
    try {
      await this.waitForPageLoad();
      const { username, displayName } = await this.getCreatorUsernameFromModal();
      await this.waitForFansToLoad();
      await this.scrollAndLoadAll();
      const fans = this.extractFansFromDOM();
      
      return {
        type: 'fans',
        payload: fans,
        creatorUsername: username,
        displayName: displayName,
        scrapedAt: Date.now()
      };
    } catch (error) {
      console.error('[FanScraper] Error:', error);
      throw error;
    }
  }

  async getCreatorUsernameFromModal() {
    const moreButtonClicked = await this.clickMoreButton();
    
    if (!moreButtonClicked) {
      return this.extractUsernameAndDisplayName();
    }
    
    await new Promise(resolve => setTimeout(resolve, 1500));
    const { username, displayName } = this.extractUsernameAndDisplayName();
    
    const backButton = document.querySelector('[class*="back"]');
    if (backButton) {
      backButton.click();
    } else {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27 }));
    }
    
    await new Promise(resolve => setTimeout(resolve, 500));
    return { username, displayName };
  }

  async clickMoreButton() {
    const moreElements = document.evaluate(
      "//a[contains(text(), 'More')] | //button[contains(text(), 'More')] | //div[contains(@class, 'more') or contains(@class, 'More')]",
      document,
      null,
      XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,
      null
    );
    
    if (moreElements.snapshotLength > 0) {
      const moreButton = moreElements.snapshotItem(0);
      moreButton.click();
      return true;
    }
    
    return false;
  }

  extractUsernameAndDisplayName() {
    const bodyText = document.body.textContent;
    let username = 'Unknown';
    let displayName = 'Unknown';
    
    const atMatch = bodyText.match(/@(\w+)/);
    if (atMatch) {
      username = atMatch[1];
    }
    
    const displayNameMatch = bodyText.match(/([a-zA-Z][a-zA-Z0-9_]*)\s+(?:@\w+|\d+\s+Fans)/i);
    if (displayNameMatch) {
      displayName = displayNameMatch[1];
    }
    
    return { username, displayName };
  }

  async clickFansTab() {
    const fansElements = document.evaluate(
      "//a[contains(text(), 'Fans')] | //button[contains(text(), 'Fans')] | //div[contains(text(), 'Fans') and not(contains(text(), 'OnlyFans'))]",
      document,
      null,
      XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,
      null
    );
    
    for (let i = 0; i < fansElements.snapshotLength; i++) {
      const element = fansElements.snapshotItem(i);
      const text = element.textContent.trim();
      
      if (text === 'Fans' || text.match(/^Fans/i)) {
        element.click();
        await new Promise(resolve => setTimeout(resolve, 2000));
        return true;
      }
    }
    
    return false;
  }

  async waitForFansToLoad() {
    await new Promise(resolve => setTimeout(resolve, 1500));
    
    for (let i = 0; i < 5; i++) {
      const hasCards = document.querySelector('[class*="user"], [class*="card"]');
      const isEmpty = document.body.textContent.includes('empty');
      
      if (hasCards || isEmpty) return;
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  }

  async waitForPageLoad() {
    for (let i = 0; i < this.maxRetries; i++) {
      const hasContent = document.querySelector('[class*="user"], [class*="card"], [class*="item"]');
      const isEmpty = document.body.textContent.includes('No users yet') || 
                      document.body.textContent.includes('empty');
      
      if (hasContent || isEmpty) {
        await new Promise(resolve => setTimeout(resolve, 1000));
        return;
      }
      
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  }

  async scrollAndLoadAll() {
    const maxScrolls = 30;
    let previousCount = 0;
    let stableCount = 0;
    
    for (let i = 0; i < maxScrolls; i++) {
      const currentCount = this.getFanElements().length;
      
      if (currentCount === previousCount) {
        stableCount++;
        if (stableCount >= 3) break;
      } else {
        stableCount = 0;
      }
      
      previousCount = currentCount;
      window.scrollTo(0, document.body.scrollHeight);
      await new Promise(resolve => setTimeout(resolve, 1500));
    }
  }

  getFanElements() {
    const selectors = [
      '[class*="user-card"]',
      '[class*="subscriber"]',
      '[class*="fan-item"]',
      'a[href*="/my/chats/"]',
      '[class*="b-username"]'
    ];
    
    for (const selector of selectors) {
      const elements = document.querySelectorAll(selector);
      if (elements.length > 0) {
        return Array.from(elements);
      }
    }
    
    return [];
  }

  extractFansFromDOM() {
    const fans = [];
    const fanElements = this.getFanElements();
    
    if (fanElements.length === 0) return fans;
    
    fanElements.forEach((element, index) => {
      try {
        const fanData = this.extractFanData(element);
        if (fanData && fanData.username) {
          fans.push(fanData);
        }
      } catch (error) {
        console.error(`[FanScraper] Error extracting fan ${index}:`, error);
      }
    });
    
    return fans;
  }

  extractFanData(element) {
    // Extract username
    const usernameEl = element.querySelector('[class*="username"]') || 
                      element.querySelector('a[href*="@"]') ||
                      element;
    
    let username = '';
    let displayName = '';
    
    // Try to get username
    const text = usernameEl.textContent || '';
    const atMatch = text.match(/@(\w+)/);
    if (atMatch) {
      username = atMatch[1];
    }
    
    // Try to get display name
    const nameEl = element.querySelector('[class*="name"]:not([class*="username"])') ||
                   element.querySelector('h3, h4, strong');
    if (nameEl) {
      displayName = nameEl.textContent.trim().replace(/@\w+/, '').trim();
    }
    
    // Get avatar URL
    const avatarEl = element.querySelector('img');
    const avatarUrl = avatarEl ? avatarEl.src : '';
    
    // Get link to profile (contains user ID)
    const linkEl = element.querySelector('a[href*="/"]');
    let ofId = '';
    if (linkEl && linkEl.href) {
      const urlMatch = linkEl.href.match(/\/(\d+)$/);
      if (urlMatch) {
        ofId = urlMatch[1];
      }
    }
    
    // Try to find subscription info
    const subText = element.textContent || '';
    const isFree = subText.includes('FREE') || subText.includes('Free');
    const isSubscribed = subText.includes('SUBSCRIBED') || subText.includes('Active');
    
    // Try to extract subscription price
    let subscriptionPrice = 0;
    const priceMatch = subText.match(/\$(\d+(?:\.\d+)?)/);
    if (priceMatch && !isFree) {
      subscriptionPrice = parseFloat(priceMatch[1]);
    }
    
    return {
      ofId: ofId || `unknown_${Date.now()}`,
      username: username || displayName || 'Unknown',
      displayName: displayName || username || 'Unknown User',
      avatarUrl: avatarUrl,
      subscribedAt: new Date().toISOString(), 
      subscriptionPrice: subscriptionPrice,
      isActive: isSubscribed,
      totalSpent: 0, 
      messagesCount: 0, 
      lastMessageAt: null 
    };
  }

  getPageElements() {
    return new Set(document.querySelectorAll('*'));
  }

  async clickMoreButton() {
    console.log('[FanScraper] Looking for More button...');
    
    const possibleSelectors = [
      'button:has-text("More")',
      'a:has-text("More")',
      '[aria-label*="More"]',
      '[class*="more"]'
    ];
    
    const allButtons = document.querySelectorAll('button, a, div[role="button"]');
    
    for (const button of allButtons) {
      const text = button.textContent?.trim().toLowerCase();
      const ariaLabel = button.getAttribute('aria-label')?.toLowerCase();
      
      if (text === 'more' || ariaLabel?.includes('more')) {
        console.log('[FanScraper] Found More button:', button);
        button.click();
        console.log('[FanScraper] Clicked More button');
        return true;
      }
    }
    
    // Try by icon or class name
    const moreIcons = document.querySelectorAll('[class*="more-icon"], [class*="menu-icon"]');
    if (moreIcons.length > 0) {
      console.log('[FanScraper] Found More icon, clicking');
      moreIcons[0].click();
      return true;
    }
    
    console.log('[FanScraper] More button not found');
    return false;
  }

  async waitForDataToAppear() {
    console.log('[FanScraper] Waiting for fan data to appear after clicking More...');
    
    const maxRetries = 20;
    let retries = 0;
    
    while (retries < maxRetries) {
      // Search the entire document for text containing fan/following counts
      const bodyText = document.body.textContent || '';
      
      // Check if we can find fan data patterns anywhere on the page
      if (bodyText.match(/\d+\s*Fans?/i) || bodyText.match(/\d+\s*Following/i)) {
        console.log('[FanScraper] Found fan data in page');
        await new Promise(resolve => setTimeout(resolve, 500)); // Wait for it to stabilize
        return true;
      }
      
      await new Promise(resolve => setTimeout(resolve, 300));
      retries++;
    }
    
    console.log('[FanScraper] Fan data did not appear within timeout');
    console.log('[FanScraper] Page text sample:', document.body.textContent?.substring(0, 500));
    return false;
  }

  extractFanDataFromPage() {
    console.log('[FanScraper] Extracting fan data from entire page...');
    
    let fanCount = 0;
    let followingCount = 0;
    let creatorUsername = '';
    
    // Get all text from the page
    const pageText = document.body.textContent || '';
    console.log('[FanScraper] Page text length:', pageText.length);
    console.log('[FanScraper] Page text sample:', pageText.substring(0, 500));
    
    try {
      // Look for pattern: "username @u123456" - the real username appears BEFORE the @ symbol
      const usernamePattern = /([a-zA-Z0-9_]{3,30})\s+@u\d+/i;
      const usernameMatch = pageText.match(usernamePattern);
      if (usernameMatch) {
        creatorUsername = usernameMatch[1];
        console.log(`[FanScraper] Found username before @: "${creatorUsername}"`);
      }
      
      // If not found with that pattern, try to find text between "post" and "@"
      if (!creatorUsername) {
        const postPattern = /post\s+([a-zA-Z0-9_]{3,30})\s+@/i;
        const postMatch = pageText.match(postPattern);
        if (postMatch) {
          creatorUsername = postMatch[1];
          console.log(`[FanScraper] Found username after 'post': "${creatorUsername}"`);
        }
      }
      
      // Fallback: look for text immediately before @username pattern
      if (!creatorUsername) {
        const beforeAtPattern = /\s([a-zA-Z0-9_]{3,30})\s+@[a-zA-Z0-9_]+\s+\d+\s+Fans?/i;
        const beforeAtMatch = pageText.match(beforeAtPattern);
        if (beforeAtMatch) {
          creatorUsername = beforeAtMatch[1];
          console.log(`[FanScraper] Found username before @ and Fans: "${creatorUsername}"`);
        }
      }
      
      // Fallback: search for @username in elements but prefer display name
      if (!creatorUsername) {
        const headerElements = document.querySelectorAll('header a, header div, header span, header strong, header h1, header h2, header h3');
        for (const el of headerElements) {
          const text = el.textContent?.trim() || '';
          if (text.startsWith('@') && text.length > 1 && text.length < 30) {
            creatorUsername = text.substring(1);
            console.log(`[FanScraper] Found username in header (fallback): "${creatorUsername}"`);
            break;
          }
        }
      }
      
      // Search for fan count using regex on entire page text
      const fansPatterns = [
        /(\d+)\s*Fans?/i,
        /Fans?:\s*(\d+)/i,
        /Fans?\s+(\d+)/i
      ];
      
      for (const pattern of fansPatterns) {
        const fansMatch = pageText.match(pattern);
        if (fansMatch) {
          fanCount = parseInt(fansMatch[1]);
          console.log(`[FanScraper] Found fan count: ${fanCount}`);
          break;
        }
      }
      
      // Search for following count
      const followingPatterns = [
        /(\d+)\s*Following/i,
        /Following:\s*(\d+)/i,
        /Following\s+(\d+)/i
      ];
      
      for (const pattern of followingPatterns) {
        const followingMatch = pageText.match(pattern);
        if (followingMatch) {
          followingCount = parseInt(followingMatch[1]);
          console.log(`[FanScraper] Found following count: ${followingCount}`);
          break;
        }
      }
      
    } catch (error) {
      console.error('[FanScraper] Error extracting from page:', error);
    }
    
    console.log(`[FanScraper] Extracted: ${fanCount} fans, ${followingCount} following, username: ${creatorUsername}`);
    
    return {
      creatorUsername: creatorUsername,
      fanCount,
      followingCount,
      summary: `${fanCount} Fans • ${followingCount} Following`
    };
  }

  async scrollAndLoadAll() {
    console.log('[FanScraper] Scrolling to load all fans...');
    
    const maxScrolls = 30;
    const scrollDelay = 1500;
    let previousCount = 0;
    let stableCount = 0;
    
    for (let i = 0; i < maxScrolls; i++) {
      const currentCount = this.getFanElements().length;
      console.log(`[FanScraper] Scroll ${i + 1}: ${currentCount} fans visible`);
      
      if (currentCount === previousCount) {
        stableCount++;
        if (stableCount >= 3) {
          console.log('[FanScraper] No new fans loaded after 3 scrolls, stopping');
          break;
        }
      } else {
        stableCount = 0;
      }
      
      previousCount = currentCount;
      
      const loadMoreBtn = this.findLoadMoreButton();
      if (loadMoreBtn) {
        console.log('[FanScraper] Found "Load More" button, clicking...');
        loadMoreBtn.click();
        await this.sleep(scrollDelay);
        continue;
      }
      
      window.scrollTo(0, document.body.scrollHeight);
      await this.sleep(scrollDelay);
      
      const fanContainer = document.querySelector('[class*="subscribers"]') || 
                          document.querySelector('[class*="user-list"]') ||
                          document.querySelector('main') ||
                          document.querySelector('[role="main"]');
      
      if (fanContainer) {
        fanContainer.scrollTop = fanContainer.scrollHeight;
      }
    }
    
    console.log('[FanScraper] Scrolling complete');
  }

  findLoadMoreButton() {
    const buttonSelectors = [
      'button[class*="load"]',
      'button[class*="pagination"]',
      '[class*="load-more"]',
      '[class*="show-more"]',
      '[aria-label*="next"]'
    ];
    
    for (const selector of buttonSelectors) {
      try {
        const btns = document.querySelectorAll(selector);
        for (const btn of btns) {
          // Exclude navigation/header/sidebar elements
          const inNav = btn.closest('nav, [class*="nav"], [class*="sidebar"], [class*="header"], [class*="menu"]');
          if (!inNav && btn.offsetParent !== null) {
            return btn;
          }
        }
      } catch (e) {
        continue;
      }
    }
    
    const allButtons = document.querySelectorAll('button, a[role="button"]');
    for (const btn of allButtons) {
      // Skip buttons in navigation/header/sidebar
      const inNav = btn.closest('nav, [class*="nav"], [class*="sidebar"], [class*="header"], [class*="menu"]');
      if (inNav) continue;
      
      const text = btn.textContent.toLowerCase().trim();
      const ariaLabel = btn.getAttribute('aria-label')?.toLowerCase() || '';
      
      const keywords = [
        'load more', 'show more', 'see more', 'view more',
        'next page', 'continue'
      ];
      
      for (const keyword of keywords) {
        if (text.includes(keyword) || ariaLabel.includes(keyword)) {
          if (btn.offsetParent !== null) {
            return btn;
          }
        }
      }
    }
    
    return null;
  }

  async waitForPageLoad() {
    console.log('[FanScraper] Waiting for page to load...');
    
    for (let i = 0; i < this.maxRetries; i++) {
      const fanList = document.querySelector('[class*="subscribers"]') || 
                     document.querySelector('[class*="user-list"]') ||
                     document.querySelector('[class*="list"]') ||
                     document.querySelector('main') ||
                     document.querySelector('[role="main"]');
      
      if (fanList && fanList.children.length > 0) {
        console.log('[FanScraper] Page loaded, found fan container');
        await this.sleep(1000);
        return;
      }
      
      console.log(`[FanScraper] Waiting... attempt ${i + 1}/${this.maxRetries}`);
      await this.sleep(this.retryDelay);
    }
    
    console.warn('[FanScraper] Page load timeout, proceeding anyway');
  }

  getFanElements() {
    const possibleSelectors = [
      '[class*="subscriber-card"]',
      '[class*="user-card"]',
      '[class*="fan-card"]',
      'main [class*="g-user-card"]',
      'main [class*="b-username"]',
      '[data-user-id]',
      'article[class*="post"]',
      'main [class*="item"]:has(img[src*="avatar"])'
    ];
    
    for (const selector of possibleSelectors) {
      try {
        const elements = document.querySelectorAll(selector);
        if (elements.length > 0 && elements.length < 100) {
          console.log(`[FanScraper] Using selector: ${selector} (${elements.length} elements)`);
          return Array.from(elements);
        }
      } catch (e) {
        continue;
      }
    }
    
    // Try finding elements with avatar images in main content
    const mainContent = document.querySelector('main') || document.body;
    const avatarImages = mainContent.querySelectorAll('img[src*="avatar"]');
    
    if (avatarImages.length > 0 && avatarImages.length < 100) {
      console.log(`[FanScraper] Found ${avatarImages.length} avatar images`);
      return Array.from(avatarImages).map(img => {
        // Get parent container that likely has user info
        return img.closest('div[class*="card"]') || 
               img.closest('article') || 
               img.closest('a') ||
               img.parentElement?.parentElement || 
               img.parentElement;
      }).filter(el => el);
    }
    
    return [];
  }

  extractFansFromDOM() {
    console.log('[FanScraper] Extracting fans from DOM...');
    
    // Check for empty state first
    const emptyMessages = [
      'nothing found',
      'no subscribers',
      'empty',
      'no fans',
      'no results'
    ];
    
    const bodyText = document.body.textContent?.toLowerCase() || '';
    const isEmpty = emptyMessages.some(msg => bodyText.includes(msg));
    
    if (isEmpty) {
      console.log('[FanScraper] Page shows empty state - no fans found');
      return [];
    }
    
    const fans = [];
    const fanElements = this.getFanElements();
    
    console.log(`[FanScraper] Found ${fanElements.length} elements with fan selector`);
    
    if (fanElements.length === 0) {
      console.log('[FanScraper] No fan elements found');
      return [];
    }
    
    fanElements.forEach((element, index) => {
      try {
        const fan = this.extractFanData(element, index);
        if (fan && this.isValidFan(fan)) {
          console.log(`[FanScraper] Fan ${index + 1}:`, {
            username: fan.username,
            displayName: fan.displayName,
            isActive: fan.isActive
          });
          fans.push(fan);
        }
      } catch (error) {
        console.error(`[FanScraper] Error extracting fan ${index}:`, error);
      }
    });
    
    const uniqueFans = this.deduplicateFans(fans);
    console.log(`[FanScraper] Extracted ${uniqueFans.length} unique fans`);
    return uniqueFans;
  }

  isValidFan(fan) {
    // Filter out navigation links and UI elements
    const invalidUsernames = [
      'cookies', 'notifications', 'chats', 'collections', 'settings',
      'my profile', 'help', 'support', 'become a creator',
      'your cards', 'add card', 'home', 'messages',
      'all', 'active', 'expired', 'restricted', 'blocked',
      'users', 'posts', 'bookmarks'
    ];
    
    const usernameLower = fan.username?.toLowerCase() || '';
    const displayNameLower = fan.displayName?.toLowerCase() || '';
    
    // Check if it's an invalid navigation item
    for (const invalid of invalidUsernames) {
      if (usernameLower.includes(invalid) || displayNameLower.includes(invalid)) {
        return false;
      }
    }
    
    // Must have avatar or valid profile URL with user ID
    const hasAvatar = fan.avatarUrl && fan.avatarUrl.includes('avatar');
    const hasValidUrl = fan.profileUrl && fan.profileUrl.match(/\/u\d+|\/[a-z0-9_-]+$/i);
    
    // Filter out generic URLs
    if (fan.profileUrl) {
      const invalidUrls = [
        '/my/', '/posts/create', '/payments/', 
        '/collections', '/notifications', '/chats'
      ];
      
      for (const invalid of invalidUrls) {
        if (fan.profileUrl.includes(invalid)) {
          return false;
        }
      }
    }
    
    return hasAvatar || hasValidUrl;
  }

  extractFanData(element, index) {
    const usernameEl = element.querySelector('[class*="username"]') || 
                      element.querySelector('[class*="name"]') ||
                      element.querySelector('a') ||
                      element.querySelector('span');
    
    const displayNameEl = element.querySelector('[class*="display"]') ||
                         element.querySelector('[class*="name"]') ||
                         element.querySelector('strong') ||
                         element.querySelector('h3');
    
    const avatarEl = element.querySelector('img');
    
    const linkEl = element.querySelector('a[href*="/"]') || 
                  (element.tagName === 'A' ? element : null);
    
    const priceEl = element.querySelector('[class*="price"]') ||
                   element.querySelector('[class*="subscription"]');
    
    const statusEl = element.querySelector('[class*="active"]') ||
                    element.querySelector('[class*="status"]');
    
    let username = usernameEl?.textContent?.trim() || '';
    if (username.startsWith('@')) {
      username = username.substring(1);
    }
    
    const displayName = displayNameEl?.textContent?.trim() || username;
    const avatar = avatarEl?.src || '';
    const profileUrl = linkEl?.href || '';
    
    let userId = '';
    if (profileUrl) {
      const urlParts = profileUrl.split('/');
      userId = urlParts[urlParts.length - 1] || urlParts[urlParts.length - 2];
    } else {
      userId = `fan_${index + 1}`;
    }
    
    const priceText = priceEl?.textContent?.trim() || '';
    const priceMatch = priceText.match(/\$?\s*(\d+[\d,]*\.?\d*)/);
    const subscriptionPrice = priceMatch ? parseFloat(priceMatch[1].replace(/,/g, '')) : 0;
    
    const statusText = statusEl?.textContent?.toLowerCase() || element.textContent?.toLowerCase() || '';
    const isActive = !statusText.includes('expired') && !statusText.includes('inactive');
    
    return {
      ofId: userId,
      username: username || `user_${index + 1}`,
      displayName: displayName || username || 'Fan',
      avatarUrl: avatar,
      profileUrl: profileUrl,
      subscribedAt: null,
      subscriptionPrice: subscriptionPrice,
      isActive: isActive,
      totalSpent: 0,
      messagesCount: 0,
      lastMessageAt: null,
      extractedAt: new Date().toISOString()
    };
  }

  deduplicateFans(fans) {
    const seen = new Set();
    const unique = [];
    
    for (const fan of fans) {
      const key = fan.username || fan.ofId;
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(fan);
      }
    }
    
    return unique;
  }

  extractGenericData() {
    console.log('[FanScraper] Extracting generic page data...');
    
    const pageData = {
      ofId: 'dom_snapshot',
      username: 'unknown',
      displayName: 'Unknown Fan',
      pageTitle: document.title,
      pageUrl: window.location.href,
      visibleText: this.getVisibleText(),
      elementCount: document.querySelectorAll('*').length,
      extractedAt: new Date().toISOString()
    };
    
    return [pageData];
  }

  getVisibleText() {
    const body = document.body;
    if (!body) return '';
    
    const text = body.innerText || body.textContent || '';
    return text.slice(0, 500);
  }

  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
