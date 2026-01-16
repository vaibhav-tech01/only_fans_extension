# Extension API Documentation

Base URL:

- Local: http://localhost:3000/api/extension

## Authentication

- POST /auth returns a JWT.
- All other endpoints require:

Authorization: Bearer <token>

## Endpoints

### GET /ping

Health check.

**Response**

`json
{  ok: true }
`

### POST /auth

Authenticate the Chrome extension.

**Request**

`json
{ userId: 1, apiKey: your_extension_api_key }
`

**Response**

`json
{
  token: jwt-token-here,
  expiresAt: 2026-02-04T00:00:00.000Z,
  user: { id: 1, email: demo@example.com }
}
`

### POST /sync

Receives scraped data.

**Request**

`json
{
  type: fans | messages | earnings | analytics,
  payload: [],
  scrapedAt: 1704067200000
}
`

**Response**

`json
{
  success: true,
  type: fans,
  processed: 100,
  created: 10,
  updated: 90
}
`

#### type=fans payload

`json
[
  {
    ofId: 12345,
    username: fan_username,
    displayName: Fan Name,
    avatarUrl: https://...,
    subscribedAt: 2024-01-01T00:00:00Z,
    subscriptionPrice: 9.99,
    isActive: true,
    totalSpent: 150.0,
    messagesCount: 45,
    lastMessageAt: 2024-12-01T00:00:00Z
  }
]
`

#### type=messages payload

`json
[
  {
    ofMessageId: msg_123,
    fanOfId: 12345,
    content: Message text,
    mediaUrl: [https://...],
    price: 0,
    sentAt: 2024-12-01T12:00:00Z,
    isFromCreator: false
  }
]
`

#### type=earnings payload

`json
{
  all: {
    period: all,
    total: 50000.0,
    subscriptions: 30000.0,
    messages: 15000.0,
    tips: 5000.0,
    posts: 0,
    referrals: 0,
    streams: 0
  },
  month: { period: month, total: 1000.0 }
}
`

#### type=analytics payload

`json
{
  totalFans: 500,
  activeFans: 450,
  newFansToday: 5,
  profileViews: 1200,
  messagesReceived: 150
}
`

### GET /status

Returns last sync timestamps + stored record counts.

**Response**

`json
{
  lastFanSync: 2026-01-05T10:00:00.000Z,
  lastMessageSync: null,
  lastEarningsSync: null,
  lastAnalyticsSync: null,
  totalFans: 500,
  totalMessages: 1250
}
`

## Errors

- 400: invalid request/payload
- 401: missing/invalid token (or invalid auth credentials)
- 500: server error
