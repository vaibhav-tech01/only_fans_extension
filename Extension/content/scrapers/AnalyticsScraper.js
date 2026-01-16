class AnalyticsScraper {
  constructor() {
    this.maxRetries = 10;
    this.retryDelay = 1000;
  }

  async scrapeAnalytics() {
    console.log('[AnalyticsScraper] Starting DOM scraping...');
    
    try {
      // Check for access restrictions
      const accessDenied = this.checkAccessRestriction();
      if (accessDenied) {
        console.warn('[AnalyticsScraper] Access restricted - not a creator account or insufficient permissions');
        return {
          type: 'analytics',
          payload: this.getEmptyAnalytics(),
          scrapedAt: Date.now(),
          error: 'Access restricted - creator account required'
        };
      }
      
      await this.waitForPageLoad();
      
      const analytics = this.extractAnalyticsFromDOM();
      
      console.log('[AnalyticsScraper] Analytics data:', analytics);
      
      return {
        type: 'analytics',
        payload: analytics,
        scrapedAt: Date.now()
      };
    } catch (error) {
      console.error('[AnalyticsScraper] Error during scraping:', error);
      return {
        type: 'analytics',
        payload: this.getEmptyAnalytics(),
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
        console.log(`[AnalyticsScraper] Found restriction keyword: "${keyword}"`);
        return true;
      }
    }
    
    // Check if URL redirected away from stats page
    if (!window.location.href.includes('stats') && !window.location.href.includes('analytics')) {
      console.log('[AnalyticsScraper] Page redirected away from analytics');
      return true;
    }
    
    return false;
  }

  async waitForPageLoad() {
    console.log('[AnalyticsScraper] Waiting for page to load...');
    
    for (let i = 0; i < this.maxRetries; i++) {
      const statsContainer = document.querySelector('[class*="stats"]') || 
                            document.querySelector('[class*="analytics"]') ||
                            document.querySelector('[class*="performance"]') ||
                            document.querySelector('main') ||
                            document.querySelector('[role="main"]');
      
      if (statsContainer && statsContainer.children.length > 0) {
        console.log('[AnalyticsScraper] Page loaded, found stats container');
        await this.sleep(1000);
        return true;
      }
      
      console.log(`[AnalyticsScraper] Retry ${i + 1}/${this.maxRetries}...`);
      await this.sleep(this.retryDelay);
    }
    
    console.log('[AnalyticsScraper] Page load timeout, proceeding anyway...');
    return false;
  }

  getEmptyAnalytics() {
    return {
      views: 0,
      likes: 0,
      subscribers: 0,
      subscriptions: 0,
      earnings: 0,
      posts: 0,
      revenue: { total: 0, subscriptions: 0, messages: 0, tips: 0, posts: 0, streams: 0 },
      engagement: { likesTotal: 0, commentsTotal: 0, viewsTotal: 0 },
      growth: { newSubscribers: 0, lostSubscribers: 0, netGrowth: 0 },
      accessible: false
    };
  }

  extractAnalyticsFromDOM() {
    console.log('[AnalyticsScraper] Extracting analytics from DOM...');
    
    const analytics = {
      views: 0,
      likes: 0,
      subscribers: 0,
      subscriptions: 0,
      earnings: 0,
      posts: 0,
      revenue: {
        total: 0,
        subscriptions: 0,
        messages: 0,
        tips: 0,
        posts: 0,
        streams: 0
      },
      engagement: {
        likesTotal: 0,
        commentsTotal: 0,
        viewsTotal: 0
      },
      growth: {
        newSubscribers: 0,
        lostSubscribers: 0,
        netGrowth: 0
      }
    };
    
    try {
      // Extract all text content and numbers from the page
      const pageText = document.body.textContent || '';
      
      // Try to find stat cards or metric containers
      const statElements = [
        ...document.querySelectorAll('[class*="stat"]'),
        ...document.querySelectorAll('[class*="metric"]'),
        ...document.querySelectorAll('[class*="card"]'),
        ...document.querySelectorAll('[class*="analytics"]'),
        ...document.querySelectorAll('[class*="performance"]')
      ];
      
      console.log(`[AnalyticsScraper] Found ${statElements.length} potential stat elements`);
      
      // Extract numbers and their labels
      for (const element of statElements) {
        const text = element.textContent?.toLowerCase() || '';
        const numbers = text.match(/\d+[\d,]*/g);
        
        if (!numbers) continue;
        
        // Views
        if (text.includes('view') && !text.includes('preview')) {
          analytics.views = this.parseNumber(numbers[0]);
          console.log(`[AnalyticsScraper] Found views: ${analytics.views}`);
        }
        
        // Likes
        if (text.includes('like')) {
          analytics.likes = this.parseNumber(numbers[0]);
          analytics.engagement.likesTotal = this.parseNumber(numbers[0]);
          console.log(`[AnalyticsScraper] Found likes: ${analytics.likes}`);
        }
        
        // Subscribers
        if (text.includes('subscriber') && !text.includes('subscription')) {
          analytics.subscribers = this.parseNumber(numbers[0]);
          console.log(`[AnalyticsScraper] Found subscribers: ${analytics.subscribers}`);
        }
        
        // Posts
        if (text.includes('post') && !text.includes('repost')) {
          analytics.posts = this.parseNumber(numbers[0]);
          console.log(`[AnalyticsScraper] Found posts: ${analytics.posts}`);
        }
        
        // Revenue/Earnings
        if (text.includes('revenue') || text.includes('earning') || text.includes('total')) {
          const dollarMatch = text.match(/\$\s*(\d+[\d,]*\.?\d*)/);
          if (dollarMatch) {
            const amount = this.parseNumber(dollarMatch[1]);
            analytics.earnings = Math.max(analytics.earnings, amount);
            analytics.revenue.total = Math.max(analytics.revenue.total, amount);
            console.log(`[AnalyticsScraper] Found earnings: $${amount}`);
          }
        }
        
        // Subscriptions revenue
        if (text.includes('subscription')) {
          const dollarMatch = text.match(/\$\s*(\d+[\d,]*\.?\d*)/);
          if (dollarMatch) {
            analytics.revenue.subscriptions = this.parseNumber(dollarMatch[1]);
            console.log(`[AnalyticsScraper] Found subscription revenue: $${analytics.revenue.subscriptions}`);
          }
        }
        
        // Tips
        if (text.includes('tip')) {
          const dollarMatch = text.match(/\$\s*(\d+[\d,]*\.?\d*)/);
          if (dollarMatch) {
            analytics.revenue.tips = this.parseNumber(dollarMatch[1]);
            console.log(`[AnalyticsScraper] Found tips: $${analytics.revenue.tips}`);
          }
        }
        
        // Messages
        if (text.includes('message')) {
          const dollarMatch = text.match(/\$\s*(\d+[\d,]*\.?\d*)/);
          if (dollarMatch) {
            analytics.revenue.messages = this.parseNumber(dollarMatch[1]);
            console.log(`[AnalyticsScraper] Found message revenue: $${analytics.revenue.messages}`);
          }
        }
        
        // New subscribers (growth)
        if (text.includes('new') && text.includes('subscriber')) {
          analytics.growth.newSubscribers = this.parseNumber(numbers[0]);
          console.log(`[AnalyticsScraper] Found new subscribers: ${analytics.growth.newSubscribers}`);
        }
        
        // Lost/churned subscribers
        if ((text.includes('lost') || text.includes('churn') || text.includes('unsubscribe')) && text.includes('subscriber')) {
          analytics.growth.lostSubscribers = this.parseNumber(numbers[0]);
          console.log(`[AnalyticsScraper] Found lost subscribers: ${analytics.growth.lostSubscribers}`);
        }
      }
      
      // Calculate net growth
      analytics.growth.netGrowth = analytics.growth.newSubscribers - analytics.growth.lostSubscribers;
      
      // Try to get summary stats from page
      this.extractSummaryStats(analytics);
      
      console.log('[AnalyticsScraper] Final analytics:', analytics);
      
    } catch (error) {
      console.error('[AnalyticsScraper] Error extracting analytics:', error);
    }
    
    return analytics;
  }

  extractSummaryStats(analytics) {
    // Look for summary or overview sections
    const summarySelectors = [
      '[class*="summary"]',
      '[class*="overview"]',
      '[class*="dashboard"]',
      '[class*="total"]'
    ];
    
    for (const selector of summarySelectors) {
      const summaryEl = document.querySelector(selector);
      if (summaryEl) {
        const text = summaryEl.textContent || '';
        console.log('[AnalyticsScraper] Found summary section:', text.substring(0, 200));
        
        // Extract any additional metrics
        const dollarAmounts = text.match(/\$\s*(\d+[\d,]*\.?\d*)/g);
        if (dollarAmounts && dollarAmounts.length > 0) {
          const amounts = dollarAmounts.map(a => this.parseNumber(a.replace('$', '')));
          analytics.earnings = Math.max(analytics.earnings, ...amounts);
          analytics.revenue.total = Math.max(analytics.revenue.total, ...amounts);
        }
        
        break;
      }
    }
  }

  parseNumber(str) {
    if (!str) return 0;
    const cleaned = str.toString().replace(/[$,\s]/g, '');
    const num = parseFloat(cleaned);
    return isNaN(num) ? 0 : num;
  }

  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
