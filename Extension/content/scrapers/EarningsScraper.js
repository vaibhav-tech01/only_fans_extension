class EarningsScraper {
  constructor() {
    this.maxRetries = 10;
    this.retryDelay = 1000;
  }

  async scrapeAll() {
    console.log('[EarningsScraper] Starting DOM scraping...');
    
    try {
      // Check for access restrictions
      const accessDenied = this.checkAccessRestriction();
      if (accessDenied) {
        console.warn('[EarningsScraper] Access restricted - not a creator account or insufficient permissions');
        return {
          type: 'earnings',
          payload: this.getEmptyEarnings(),
          scrapedAt: Date.now(),
          error: 'Access restricted - creator account required'
        };
      }
      
      await this.waitForPageLoad();
      
      const earnings = this.extractEarningsFromDOM();
      console.log('[EarningsScraper] Extracted earnings:', earnings);
      
      return {
        type: 'earnings',
        payload: earnings,
        scrapedAt: Date.now()
      };
      
    } catch (error) {
      console.error('[EarningsScraper] Failed:', error);
      return {
        type: 'earnings',
        payload: this.getEmptyEarnings(),
        scrapedAt: Date.now(),
        error: error.message
      };
    }
  }

  checkAccessRestriction() {
    const bodyText = document.body.textContent?.toLowerCase() || '';
    const restrictedKeywords = [
      'access denied',
      'not available',
      'creator only',
      'become a creator',
      'you need to be a creator',
      'this page is only available to creators',
      'restricted access'
    ];
    
    for (const keyword of restrictedKeywords) {
      if (bodyText.includes(keyword)) {
        console.log(`[EarningsScraper] Found restriction keyword: "${keyword}"`);
        return true;
      }
    }
    
    // Check if URL redirected away from earnings page
    if (!window.location.href.includes('earnings') && !window.location.href.includes('statements')) {
      console.log('[EarningsScraper] Page redirected away from earnings');
      return true;
    }
    
    return false;
  }

  async waitForPageLoad() {
    console.log('[EarningsScraper] Waiting for page to load...');
    
    for (let i = 0; i < this.maxRetries; i++) {
      const earningsContainer = document.querySelector('[class*="earnings"]') || 
                                document.querySelector('[class*="statement"]') ||
                                document.querySelector('main') ||
                                document.querySelector('[role="main"]');
      
      if (earningsContainer && earningsContainer.children.length > 0) {
        console.log('[EarningsScraper] Page loaded, found earnings container');
        await this.sleep(1000);
        return;
      }
      
      console.log(`[EarningsScraper] Waiting... attempt ${i + 1}/${this.maxRetries}`);
      await this.sleep(this.retryDelay);
    }
    
    console.warn('[EarningsScraper] Page load timeout, proceeding anyway');
  }

  getEmptyEarnings() {
    return {
      all: { period: 'all', total: 0, subscriptions: 0, messages: 0, tips: 0, posts: 0, referrals: 0, streams: 0 },
      month: { period: 'month', total: 0, subscriptions: 0, messages: 0, tips: 0, posts: 0, referrals: 0, streams: 0 },
      week: { period: 'week', total: 0, subscriptions: 0, messages: 0, tips: 0, posts: 0, referrals: 0, streams: 0 },
      day: { period: 'day', total: 0, subscriptions: 0, messages: 0, tips: 0, posts: 0, referrals: 0, streams: 0 },
      accessible: false
    };
  }

  extractEarningsFromDOM() {
    console.log('[EarningsScraperDOM] Extracting earnings from DOM...');
    
    const earnings = {
      all: this.extractPeriodData('all'),
      month: this.extractPeriodData('month'),
      week: this.extractPeriodData('week'),
      day: this.extractPeriodData('day')
    };
    
    console.log('[EarningsScraperDOM] Complete data:', JSON.stringify(earnings, null, 2));
    
    return earnings;
  }

  extractPeriodData(period) {
    const data = {
      period: period,
      total: 0,
      subscriptions: 0,
      messages: 0,
      tips: 0,
      posts: 0,
      referrals: 0,
      streams: 0
    };
    
    const possibleSelectors = [
      `[data-period="${period}"]`,
      `[class*="${period}"]`,
      `[class*="earnings"]`,
      `[class*="revenue"]`,
      `[class*="income"]`,
      'span', 'div', 'p'
    ];
    
    const allElements = document.querySelectorAll('*');
    const textContent = document.body.innerText || document.body.textContent || '';
    
    const amountPattern = /\$?\s*(\d+[\d,]*\.?\d*)/g;
    const amounts = [];
    let match;
    
    while ((match = amountPattern.exec(textContent)) !== null) {
      const amount = parseFloat(match[1].replace(/,/g, ''));
      if (!isNaN(amount) && amount > 0) {
        amounts.push(amount);
      }
    }
    
    console.log(`[EarningsScraperDOM] Found ${amounts.length} amounts for ${period}:`, amounts.slice(0, 10));
    
    if (amounts.length > 0) {
      data.total = Math.max(...amounts);
    }
    
    const labels = this.findEarningsLabels();
    console.log(`[EarningsScraperDOM] Found labels:`, labels);
    
    for (const label of labels) {
      const value = this.extractValueNearLabel(label.element, label.text);
      
      if (label.text.toLowerCase().includes('subscription')) {
        data.subscriptions = value;
      } else if (label.text.toLowerCase().includes('message')) {
        data.messages = value;
      } else if (label.text.toLowerCase().includes('tip')) {
        data.tips = value;
      } else if (label.text.toLowerCase().includes('post')) {
        data.posts = value;
      } else if (label.text.toLowerCase().includes('referral')) {
        data.referrals = value;
      } else if (label.text.toLowerCase().includes('stream')) {
        data.streams = value;
      } else if (label.text.toLowerCase().includes('total')) {
        if (value > data.total) {
          data.total = value;
        }
      }
    }
    
    return data;
  }

  findEarningsLabels() {
    const labels = [];
    const keywords = [
      'subscription', 'message', 'tip', 'post', 'referral', 'stream', 
      'total', 'revenue', 'earnings', 'income'
    ];
    
    const allElements = document.querySelectorAll('span, div, p, label, th, td');
    
    allElements.forEach(el => {
      const text = el.textContent?.trim().toLowerCase() || '';
      
      for (const keyword of keywords) {
        if (text.includes(keyword)) {
          labels.push({
            element: el,
            text: el.textContent?.trim() || ''
          });
          break;
        }
      }
    });
    
    return labels;
  }

  extractValueNearLabel(labelElement, labelText) {
    const siblings = [
      labelElement.nextElementSibling,
      labelElement.previousElementSibling,
      labelElement.parentElement?.nextElementSibling,
      labelElement.parentElement?.previousElementSibling
    ];
    
    for (const sibling of siblings) {
      if (!sibling) continue;
      
      const text = sibling.textContent?.trim() || '';
      const amountMatch = text.match(/\$?\s*(\d+[\d,]*\.?\d*)/);
      
      if (amountMatch) {
        const amount = parseFloat(amountMatch[1].replace(/,/g, ''));
        if (!isNaN(amount)) {
          return amount;
        }
      }
    }
    
    const parentText = labelElement.textContent?.trim() || '';
    const amountMatch = parentText.match(/\$?\s*(\d+[\d,]*\.?\d*)/);
    
    if (amountMatch) {
      const amount = parseFloat(amountMatch[1].replace(/,/g, ''));
      if (!isNaN(amount)) {
        return amount;
      }
    }
    
    return 0;
  }

  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
