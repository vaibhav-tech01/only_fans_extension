class MessageScraper {
  constructor() {
    this.maxRetries = 10;
    this.retryDelay = 1000;
  }

  async scrapeChatList() {
    console.log('[MessageScraper] Starting chat list scrape...');
    
    try {
      await this.waitForPageLoad();
      
      await this.scrollAndLoadAll();
      
      const chats = this.extractChatsFromDOM();
      console.log(`[MessageScraper] Found ${chats.length} chats in DOM`);
      
      console.log('[MessageScraper] Complete data:', JSON.stringify(chats, null, 2));
      
      return {
        type: 'messages_chat_list',
        payload: chats,
        scrapedAt: Date.now()
      };
      
    } catch (error) {
      console.error('[MessageScraper] Failed:', error);
      throw error;
    }
  }

  async scrapeConversationMessages(fanOfId, limit = 50) {
    console.log('[MessageScraper] Starting conversation scrape for fanOfId:', fanOfId);

    await this.waitForConversationLoad();

    const messages = this.extractMessagesFromConversation(String(fanOfId || ''), limit);
    console.log(`[MessageScraper] Extracted ${messages.length} messages for fanOfId=${fanOfId}`);

    return {
      type: 'messages',
      payload: messages,
      scrapedAt: Date.now()
    };
  }

  async scrollAndLoadAll() {
    console.log('[MessageScraper] Scrolling to load all chats...');
    
    const maxScrolls = 20;
    const scrollDelay = 1500;
    let previousCount = 0;
    let stableCount = 0;
    
    for (let i = 0; i < maxScrolls; i++) {
      const currentCount = document.querySelectorAll('[class*="conversation"]').length;
      console.log(`[MessageScraper] Scroll ${i + 1}: ${currentCount} chats visible`);
      
      if (currentCount === previousCount) {
        stableCount++;
        if (stableCount >= 3) {
          console.log('[MessageScraper] No new chats loaded after 3 scrolls, stopping');
          break;
        }
      } else {
        stableCount = 0;
      }
      
      previousCount = currentCount;
      
      const loadMoreBtn = this.findLoadMoreButton();
      if (loadMoreBtn) {
        console.log('[MessageScraper] Found "Load More" button, clicking...');
        loadMoreBtn.click();
        await this.sleep(scrollDelay);
        continue;
      }
      
      window.scrollTo(0, document.body.scrollHeight);
      await this.sleep(scrollDelay);
      
      const chatContainer = document.querySelector('[class*="chats"]') || 
                           document.querySelector('main') ||
                           document.querySelector('[role="main"]');
      
      if (chatContainer) {
        chatContainer.scrollTop = chatContainer.scrollHeight;
      }
    }
    
    console.log('[MessageScraper] Scrolling complete');
  }

  findLoadMoreButton() {
    const buttonSelectors = [
      'button[class*="load"]',
      'button[class*="pagination"]',
      '[class*="load-more"]',
      '[class*="show-more"]',
      '[class*="next-page"]',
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
      const text = btn.textContent.toLowerCase().trim();
      const ariaLabel = btn.getAttribute('aria-label')?.toLowerCase() || '';
      
      const keywords = [
        'load', 'more', 'show', 'next', 'continue',
        'see more', 'view more', 'load more', 'show more',
        'next page', 'more messages', 'older', 'previous'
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
    console.log('[MessageScraper] Waiting for page to load...');
    
    for (let i = 0; i < this.maxRetries; i++) {
      const chatList = document.querySelector('[class*="chats"]') || 
                       document.querySelector('[class*="list"]') ||
                       document.querySelector('main') ||
                       document.querySelector('[role="main"]');
      
      if (chatList && chatList.children.length > 0) {
        console.log('[MessageScraper] Page loaded, found chat container');
        await this.sleep(1000);
        return;
      }
      
      console.log(`[MessageScraper] Waiting... attempt ${i + 1}/${this.maxRetries}`);
      await this.sleep(this.retryDelay);
    }
    
    console.warn('[MessageScraper] Page load timeout, proceeding anyway');
  }

  extractChatsFromDOM() {
    console.log('[MessageScraper] Extracting chats from DOM...');
    
    const chats = [];
    
    const possibleSelectors = [
      '[class*="chat-item"]',
      '[class*="conversation"]',
      '[class*="message-item"]',
      'a[href*="/my/chats/"]',
      '[data-chat]',
      'main [class*="item"]'
    ];
    
    let chatElements = [];
    for (const selector of possibleSelectors) {
      chatElements = document.querySelectorAll(selector);
      if (chatElements.length > 0) {
        console.log(`[MessageScraper] Found ${chatElements.length} elements with selector: ${selector}`);
        break;
      }
    }
    
    if (chatElements.length === 0) {
      console.log('[MessageScraper] No chat elements found, trying generic extraction...');
      return this.extractGenericData();
    }
    
    chatElements.forEach((element, index) => {
      try {
        const chat = this.extractChatData(element, index);
        if (chat) {
          // Check for duplicates before adding
          const isDuplicate = chats.some(existingChat => 
            existingChat.username === chat.username && 
            existingChat.lastMessage === chat.lastMessage &&
            existingChat.lastMessageTime === chat.lastMessageTime
          );
          
          if (!isDuplicate) {
            console.log(`[MessageScraper] Chat ${chats.length + 1}:`, {
              username: chat.username,
              lastMessage: chat.lastMessage?.substring(0, 50) || '(no message)',
              time: chat.lastMessageTime
            });
            chats.push(chat);
          } else {
            console.log(`[MessageScraper] Skipping duplicate chat: ${chat.username}`);
          }
        }
      } catch (error) {
        console.error(`[MessageScraper] Error extracting chat ${index}:`, error);
      }
    });
    
    console.log(`[MessageScraper] Extracted ${chats.length} chats total`);
    return chats;
  }

  extractChatData(element, index) {
    const usernameEl = element.querySelector('[class*="name"]') || 
                      element.querySelector('[class*="username"]') ||
                      element.querySelector('h3') ||
                      element.querySelector('strong');
    
    const messageEl = element.querySelector('[class*="message"]') || 
                     element.querySelector('[class*="text"]') ||
                     element.querySelector('p');
    
    const timeEl = element.querySelector('[class*="time"]') || 
                  element.querySelector('time') ||
                  element.querySelector('span[class*="date"]');
    
    const avatarEl = element.querySelector('img');
    
    const linkEl = element.querySelector('a[href*="/my/chats/"]') || 
                  (element.tagName === 'A' ? element : null);
    
    const username = usernameEl?.textContent?.trim() || '';
    const lastMessage = messageEl?.textContent?.trim() || '';
    const timestamp = timeEl?.textContent?.trim() || timeEl?.getAttribute('datetime') || '';
    const avatar = avatarEl?.src || '';
    const chatUrl = linkEl?.href || '';
    const fanOfId = this.parseFanOfIdFromChatUrl(chatUrl) || this.parseFanOfIdFromElement(element) || username;
    
    // Skip if no username found
    if (!username) {
      return null;
    }
    
    return {
      fanOfId,
      username: username,
      lastMessage: lastMessage,
      lastMessageTime: timestamp,
      avatarUrl: avatar,
      chatUrl: chatUrl,
      extractedAt: new Date().toISOString()
    };
  }

  parseFanOfIdFromChatUrl(url) {
    if (!url) return '';
    try {
      const u = new URL(url);
      const parts = u.pathname.split('/').filter(Boolean);
      // typical: /my/chats/<id>
      const last = parts[parts.length - 1] || '';
      return last;
    } catch (e) {
      return '';
    }
  }

  parseFanOfIdFromElement(el) {
    // Try common attributes
    const attrs = ['data-user-id', 'data-id', 'data-userid'];
    for (const a of attrs) {
      const v = el.getAttribute?.(a);
      if (v) return String(v);
    }
    return '';
  }

  async waitForConversationLoad() {
    console.log('[MessageScraper] Waiting for conversation to load...');
    for (let i = 0; i < this.maxRetries; i++) {
      const msgRoot =
        document.querySelector('[class*="chat"]') ||
        document.querySelector('[class*="messages"]') ||
        document.querySelector('main') ||
        document.querySelector('[role="main"]');

      if (msgRoot && msgRoot.querySelectorAll('time, [datetime], [class*="message"]').length > 0) {
        await this.sleep(1000);
        return;
      }

      await this.sleep(this.retryDelay);
    }
    console.warn('[MessageScraper] Conversation load timeout, proceeding anyway');
  }

  extractMessagesFromConversation(fanOfId, limit) {
    const candidates = this.findMessageElements();
    const out = [];

    for (const el of candidates) {
      const msg = this.extractMessageRecord(el, fanOfId);
      if (msg) out.push(msg);
    }

    // Keep newest last, limit from the end
    const trimmed = out.slice(Math.max(0, out.length - limit));
    return trimmed;
  }

  findMessageElements() {
    const selectors = [
      '[data-message-id]',
      '[data-id][class*="message"]',
      '[class*="message"][class*="item"]',
      '[class*="message"]',
      '[class*="chat"] [class*="message"]',
    ];

    for (const sel of selectors) {
      try {
        const els = Array.from(document.querySelectorAll(sel));
        if (els.length > 5) return els;
      } catch (e) {
        // ignore
      }
    }

    // Fallback: scan likely bubbles in main area
    const main = document.querySelector('main') || document.body;
    const all = Array.from(main.querySelectorAll('div, article, li')).filter((el) => {
      const t = (el.textContent || '').trim();
      return t.length > 0 && t.length < 5000 && (el.querySelector('time') || el.getAttribute('datetime'));
    });

    return all.slice(0, 500);
  }

  extractMessageRecord(el, fanOfId) {
    const rawId =
      el.getAttribute?.('data-message-id') ||
      el.getAttribute?.('data-messageid') ||
      el.getAttribute?.('data-id') ||
      el.id ||
      '';

    const timeEl = el.querySelector?.('time[datetime]') || el.querySelector?.('time') || null;
    const timeRaw = timeEl?.getAttribute('datetime') || timeEl?.getAttribute('title') || timeEl?.textContent || '';
    const sentAt = this.normalizeDateTime(timeRaw) || new Date().toISOString();

    const text = this.extractMessageText(el);
    const mediaUrl = this.extractMediaUrls(el);
    const price = this.extractPrice(el);
    const isFromCreator = this.detectIsFromCreator(el);

    const ofMessageId = rawId ? String(rawId) : this.stableId(`${fanOfId}|${sentAt}|${text}|${(mediaUrl || []).join(',')}|${price ?? ''}|${isFromCreator ?? ''}`);

    if (!fanOfId || !ofMessageId) return null;

    return {
      ofMessageId,
      fanOfId,
      content: text || null,
      mediaUrl: mediaUrl && mediaUrl.length ? mediaUrl : null,
      price: price == null ? null : price,
      sentAt,
      isFromCreator: isFromCreator == null ? null : isFromCreator,
    };
  }

  extractMessageText(el) {
    // Try common content nodes first
    const contentEl =
      el.querySelector?.('[class*="text"]') ||
      el.querySelector?.('[class*="content"]') ||
      el.querySelector?.('p') ||
      null;
    const t = (contentEl?.textContent || el.textContent || '').trim();
    // Remove timestamp-only nodes
    return t;
  }

  extractMediaUrls(el) {
    const urls = new Set();
    const imgs = el.querySelectorAll?.('img') || [];
    imgs.forEach((img) => {
      const src = img.getAttribute('src') || img.src;
      if (src && src.startsWith('http')) urls.add(src);
    });

    const links = el.querySelectorAll?.('a[href]') || [];
    links.forEach((a) => {
      const href = a.getAttribute('href') || a.href;
      if (href && href.startsWith('http') && !href.includes('/my/chats')) urls.add(href);
    });

    return Array.from(urls);
  }

  extractPrice(el) {
    const t = (el.textContent || '').replace(/\s+/g, ' ');
    const m = t.match(/\$\s*(\d+(?:\.\d+)?)/);
    if (!m) return null;
    const n = Number(m[1]);
    return Number.isFinite(n) ? n : null;
  }

  detectIsFromCreator(el) {
    // Heuristic only; backend accepts null.
    const cls = (el.className || '').toString().toLowerCase();
    if (cls.includes('from-me') || cls.includes('owner') || cls.includes('creator')) return true;
    if (cls.includes('from-them') || cls.includes('fan')) return false;
    return null;
  }

  normalizeDateTime(raw) {
    if (!raw) return '';
    const s = String(raw).trim();
    // If already ISO-like
    const d1 = new Date(s);
    if (!Number.isNaN(d1.getTime())) return d1.toISOString();

    // If only time like "13:45", assume today local
    const tm = s.match(/^(\d{1,2}):(\d{2})$/);
    if (tm) {
      const now = new Date();
      const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate(), Number(tm[1]), Number(tm[2]), 0);
      return dt.toISOString();
    }

    return '';
  }

  stableId(input) {
    // Simple DJB2 hash
    let hash = 5381;
    const str = String(input || '');
    for (let i = 0; i < str.length; i++) {
      hash = ((hash << 5) + hash) + str.charCodeAt(i);
      hash |= 0;
    }
    return `m_${Math.abs(hash)}`;
  }

  extractGenericData() {
    console.log('[MessageScraper] Extracting generic page data...');
    
    const pageData = {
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
