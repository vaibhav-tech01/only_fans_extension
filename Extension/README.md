# OptimaAI Creator Assistant - Chrome Extension

## Project Structure

```
Scrapper/
├── extension/                       # Production build (DEV_MODE=false)
│   ├── manifest.json               # Extension configuration
│   ├── background/
│   │   └── service-worker.js      # Background coordinator, periodic sync
│   ├── content/
│   │   ├── injector.js            # Injected into OnlyFans pages
│   │   ├── pageurls.js            # Contains pages urls
│   │   └── scrapers/
│   │       ├── EarningsScraper.js # Extracts earnings data
│   │       ├── MessageScraper.js  # Extracts message conversations
│   │       ├── FanScraper.js      # Extracts fan/subscriber cards
│   │       └── AnalyticsScraper.js # Extracts analytics statistics
│   ├── popup/
│   │   ├── popup.html             # Extension popup UI
│   │   ├── popup.css              # Black & white styling
│   │   └── popup.js               # Popup controller
│   ├── utils/
│   │   └── AuthManager.js         # Authentication manager
│   └── assets/
│       └── icons/                 # Extension icons (placeholder)
│
```

## What's Implemented

### Core Features
- **All 4 Data Scrapers** - Earnings, Messages, Fans, Analytics
- **Periodic Auto-Sync** - Runs every 15 minutes automatically
- **Backend Integration (Part 1B)** - Auth + sync to the Express backend (`/api/extension/auth` + `/api/extension/sync`)
- **DEV_MODE Toggle** - Downloads JSON files in Test mode
- **Authentication System** - Real-time OnlyFans session validation
- **Username Display** - Shows creator username dynamically
- **Fresh Data Fetching** - Always validates with OnlyFans on popup open

### Scrapers
- **FanScraper** - Extracts individual fan profile cards with username, avatar, subscription details
- **MessageScraper** - Extracts all conversations with message counts and timestamps
- **EarningsScraper** - Extracts earnings breakdown and totals
- **AnalyticsScraper** - Extracts profile views, likes, and other statistics

### Authentication
- Real-time session validation with OnlyFans
- Reads from `localStorage.initObject` and `sessionStorage.vuexSession`
- Proper logout detection
- No cached/stale data issues

### Technical
- Chrome Manifest V3 compliant
- Proper permissions and CSP compliance
- Message passing between components
- Chrome storage management
- Error handling and logging

## Installation & Usage

### Loading the Extension:

**For Testing:**
1. Open Chrome and navigate to `chrome://extensions/`
2. Enable "Developer mode" (toggle in top right)
3. Click "Load unpacked"
4. Select the `Extension` folder

### How to Use:

1. Log into your OnlyFans creator account
2. Click the OptimaAI extension icon in your toolbar
3. Extension will show:
   - Connection status (Connected/Not Connected)
   - Your OnlyFans username (has slow update if username changes (issue is from onlyfans server not the code)) -- although this username isn't passed with json, the actual updated username is passed with json
   - Last sync timestamp
4. Click "Fetch Data" to manually trigger data extraction
5. In the popup, configure **Backend API** (API Base URL + Backend User ID + Backend API Key) and click **Save & Connect**
6. Click **Fetch Data** to scrape and POST to backend `/api/extension/sync`
7. Check console logs (Extension service worker + backend server logs)

### Backend payload contract (sent by the extension)

```json
{
  "type": "fans",
  "scrapedAt": 1730000000000,
  "payload": [
    {
      "ofId": "fan_1",
      "username": "fan_one",
      "displayName": "Fan One",
      "avatarUrl": "https://...",
      "subscribedAt": "2026-01-01T00:00:00.000Z",
      "subscriptionPrice": 9.99,
      "isActive": true,
      "totalSpent": 0,
      "messagesCount": 0,
      "lastMessageAt": null
    }
  ]
}
```

### DEV_MODE Setting

In `background/service-worker.js`:

```javascript
const DEV_MODE = false; // Set to true to enable JSON downloads
```

- **Test**: `DEV_MODE = true` (downloads JSON files)
- **Production**: `DEV_MODE = false` (console logs only)

### Periodic Sync

Automatic sync runs every 15 minutes via Chrome alarms API:
- Triggers in background even when popup is closed
- Sequence: Fans → Messages → Earnings → Analytics
- Outputs JSON to console (and downloads in Test mode)



## Known Issues & Limitations

- **Username Format**: OnlyFans stores usernames differently per account (some with "u" prefix, some without)
- **Creator Accounts Only**: Extension is designed for OnlyFans creator accounts, not regular users
- **OnlyFans UI Changes**: May break if OnlyFans updates their page structure
- **Rate Limiting**: No guaranteed protection against OnlyFans rate limiting if limit is low (untested with large accounts)