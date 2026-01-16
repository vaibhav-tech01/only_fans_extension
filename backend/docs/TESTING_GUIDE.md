# Testing Guide

## 1) Configure env

- Copy .env.example to .env
- Set:
  - DATABASE_URL
  - EXTENSION_JWT_SECRET

## 2) Create tables

### Standalone demo (includes a minimal users table)

`ash
psql -U YOUR_USER -d YOUR_DB -f migrations/000_create_users_table_demo.sql
psql -U YOUR_USER -d YOUR_DB -f migrations/001_create_fans_table.sql
psql -U YOUR_USER -d YOUR_DB -f migrations/002_create_messages_table.sql
psql -U YOUR_USER -d YOUR_DB -f migrations/003_create_earnings_table.sql
psql -U YOUR_USER -d YOUR_DB -f migrations/004_create_analytics_table.sql
psql -U YOUR_USER -d YOUR_DB -f migrations/005_update_users_table.sql
`

## 3) Run server

`ash
npm run dev
`

## 4) Manual tests with cURL

### Ping

`ash
curl http://localhost:3000/api/extension/ping
`

### Auth (demo)

If you ran the demo migrations, user 1 will have extension_api_key = demo_api_key.

`ash
curl -X POST http://localhost:3000/api/extension/auth \
  -H  Content-Type: application/json \
  -d '{userId:1,apiKey:demo_api_key}'
`

Copy the 	oken from the response.

### Sync: fans

`ash
curl -X POST http://localhost:3000/api/extension/sync \
  -H Content-Type: application/json \
  -H Authorization: Bearer YOUR_TOKEN \
  -d '{
    type: fans,
    payload: [{
      ofId: 12345,
      username: testfan,
      displayName: Test Fan,
      avatarUrl: https://example.com/avatar.jpg,
      subscribedAt: 2024-01-01T00:00:00Z,
      subscriptionPrice: 9.99,
      isActive: true,
      totalSpent: 100.0,
      messagesCount: 10,
      lastMessageAt: 2024-12-01T00:00:00Z
    }],
    scrapedAt: 1704067200000
  }'
`

### Sync: messages

`ash
curl -X POST http://localhost:3000/api/extension/sync \
  -H Content-Type: application/json \
  -H Authorization: Bearer YOUR_TOKEN \
  -d '{
    type: messages,
    payload: [{
      ofMessageId: msg_123,
      fanOfId: 12345,
      content: Hello,
      mediaUrl: [https://example.com/media.jpg],
      price: 0,
      sentAt: 2024-12-01T12:00:00Z,
      isFromCreator: false
    }],
    scrapedAt: 1704067200000
  }'
`

### Sync: earnings

`ash
curl -X POST http://localhost:3000/api/extension/sync \
  -H Content-Type: application/json \
  -H Authorization: Bearer YOUR_TOKEN \
  -d '{
    type: earnings,
    payload: {
      all: {period:all,total:50000,subscriptions:30000,messages:15000,tips:5000,posts:0,referrals:0,streams:0},
      month: {period:month,total:1000,subscriptions:600,messages:300,tips:100,posts:0,referrals:0,streams:0}
    },
    scrapedAt: 1704067200000
  }'
`

### Sync: analytics

`ash
curl -X POST http://localhost:3000/api/extension/sync \
  -H Content-Type: application/json \
  -H Authorization: Bearer YOUR_TOKEN \
  -d '{
    type: analytics,
    payload: {totalFans:500,activeFans:450,newFansToday:5,profileViews:1200,messagesReceived:150},
    scrapedAt: 1704067200000
  }'
`

### Status

`ash
curl http://localhost:3000/api/extension/status \
  -H Authorization: Bearer YOUR_TOKEN
`

## 5) Verify in DB

`sql
SELECT * FROM fans WHERE user_id = 1;
SELECT * FROM messages WHERE user_id = 1 ORDER BY sent_at DESC LIMIT 10;
SELECT * FROM earnings WHERE user_id = 1;
SELECT * FROM analytics WHERE user_id = 1 ORDER BY date DESC LIMIT 7;
`
