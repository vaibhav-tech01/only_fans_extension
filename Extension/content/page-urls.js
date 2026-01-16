/**
 * Centralized URL configuration for all scrapers
 * Edit these URLs if OnlyFans changes their page structure
 * if edited, also update background/service-worker.js urls to match
 */

const PAGE_URLS = {
  // Earnings/Statements page
  EARNINGS: 'https://onlyfans.com/my/statements/earnings',
  
  // Messages/Chats page
  MESSAGES: 'https://onlyfans.com/my/chats/',
  
  // Fans/Subscribers page
  FANS: 'https://onlyfans.com/my/collections/user-lists/subscribers/active',
  
  // Analytics/Stats page
  ANALYTICS: 'https://onlyfans.com/my/stats',
  
  // Base URL
  BASE: 'https://onlyfans.com'
};

console.log('[PageURLs] URL configuration loaded:', PAGE_URLS);
