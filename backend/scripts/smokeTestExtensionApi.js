/* eslint-disable no-console */
const { spawn } = require('node:child_process');
const path = require('node:path');

require('dotenv').config();

const { prisma } = require('../src/db/prisma');

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function httpJson(url, { method = 'GET', headers = {}, body } = {}) {
  const res = await fetch(url, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : null;
  } catch (_) {
    json = { _nonJsonBody: text };
  }

  return { status: res.status, json };
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required in .env to run smoke tests');

  // Provide a de   fault secret for local testing if not set.
  const jwtSecret = process.env.EXTENSION_JWT_SECRET || 'smoke_test_secret';

  // Ensure we have a known user/apiKey for auth tests.
  await prisma.user.upsert({
    where: { id: 1 },
    create: { id: 1, email: 'demo@example.com', extensionApiKey: 'demo_api_key', extensionInstalled: false },
    update: { email: 'demo@example.com', extensionApiKey: 'demo_api_key' },
  });

  // Clean up prior test data for deterministic assertions.
  await prisma.message.deleteMany({ where: { userId: 1 } });
  await prisma.analytics.deleteMany({ where: { userId: 1 } });
  await prisma.earning.deleteMany({ where: { userId: 1 } });
  await prisma.fan.deleteMany({ where: { userId: 1 } });

  const host = process.env.SMOKE_TEST_HOST || 'localhost';
  const port = Number(process.env.SMOKE_TEST_PORT || 3999);
  const baseUrl = `http://${host}:${port}/api/extension`;

  const serverProc = spawn(process.execPath, [path.join('src', 'server.js')], {
    cwd: path.join(__dirname, '..'),
    env: {
      ...process.env,
      PORT: String(port),
      EXTENSION_JWT_SECRET: jwtSecret,
      NODE_ENV: 'test',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  serverProc.stdout.on('data', (d) => process.stdout.write(String(d)));
  serverProc.stderr.on('data', (d) => process.stderr.write(String(d)));

  try {
    // Wait for server to respond
    let up = false;
    for (let i = 0; i < 30; i += 1) {
      try {
        const r = await httpJson(`${baseUrl}/ping`);
        if (r.status === 200 && r.json?.ok === true) {
          up = true;
          break;
        }
      } catch (_) {
        // ignore while booting
      }
      await sleep(250);
    }
    assert(up, 'Server did not come up in time');

    const results = [];
    const push = (name, ok, details) => results.push({ name, ok, details });

    // GET /ping
    {
      const r = await httpJson(`${baseUrl}/ping`);
      push('GET /ping', r.status === 200 && r.json?.ok === true, r);
    }

    // GET /status (no auth)
    {
      const r = await httpJson(`${baseUrl}/status`);
      push('GET /status (no token) => 401', r.status === 401, r);
    }

    // POST /sync (no auth)
    {
      const r = await httpJson(`${baseUrl}/sync`, { method: 'POST', body: { type: 'fans', payload: [] } });
      push('POST /sync (no token) => 401', r.status === 401, r);
    }

    // POST /auth bad request
    {
      const r = await httpJson(`${baseUrl}/auth`, { method: 'POST', body: {} });
      push('POST /auth (missing fields) => 400', r.status === 400, r);
    }

    // POST /auth wrong api key
    {
      const r = await httpJson(`${baseUrl}/auth`, { method: 'POST', body: { userId: 1, apiKey: 'wrong' } });
      push('POST /auth (wrong apiKey) => 401', r.status === 401, r);
    }

    // POST /auth success
    let token;
    {
      const r = await httpJson(`${baseUrl}/auth`, { method: 'POST', body: { userId: 1, apiKey: 'demo_api_key' } });
      token = r.json?.token;
      push('POST /auth (ok) => 200 + token', r.status === 200 && typeof token === 'string' && token.length > 10, {
        status: r.status,
        json: { ...r.json, token: token ? '<redacted>' : null },
      });
    }

    const authz = { Authorization: `Bearer ${token}` };

    // POST /sync fans
    const scrapedAtFans = Date.now();
    {
      const body = {
        type: 'fans',
        scrapedAt: scrapedAtFans,
        payload: [
          {
            ofId: 'fan_1',
            username: 'fan_one',
            displayName: 'Fan One',
            avatarUrl: null,
            subscribedAt: new Date().toISOString(),
            subscriptionPrice: 9.99,
            isActive: true,
            totalSpent: 12.34,
            messagesCount: 2,
            lastMessageAt: new Date().toISOString(),
          },
        ],
      };
      const r = await httpJson(`${baseUrl}/sync`, { method: 'POST', headers: authz, body });
      push('POST /sync (fans) => 200', r.status === 200 && r.json?.success === true && r.json?.type === 'fans', r);
    }

    // Verify fan persisted
    {
      const fan = await prisma.fan.findUnique({
        where: { userId_ofId: { userId: 1, ofId: 'fan_1' } },
        select: { id: true, username: true, displayName: true, subscriptionPrice: true, totalSpent: true },
      });
      push(
        'DB: fan upserted with fields',
        !!fan && fan.username === 'fan_one' && fan.displayName === 'Fan One',
        fan
      );
    }

    // POST /sync messages
    const scrapedAtMessages = Date.now();
    {
      const body = {
        type: 'messages',
        scrapedAt: scrapedAtMessages,
        payload: [
          {
            ofMessageId: 'msg_1',
            fanOfId: 'fan_1',
            content: 'Hello',
            mediaUrl: ['https://example.com/a.jpg'],
            price: 0,
            sentAt: new Date().toISOString(),
            isFromCreator: false,
          },
        ],
      };
      const r = await httpJson(`${baseUrl}/sync`, { method: 'POST', headers: authz, body });
      push(
        'POST /sync (messages) => 200',
        r.status === 200 && r.json?.success === true && r.json?.type === 'messages',
        r
      );
    }

    // Verify message persisted and linked to fan
    {
      const msg = await prisma.message.findUnique({
        where: { userId_ofMessageId: { userId: 1, ofMessageId: 'msg_1' } },
        select: { id: true, fanId: true, fanOfId: true, content: true, mediaUrls: true },
      });
      push(
        'DB: message upserted + fan link resolved',
        !!msg && msg.fanOfId === 'fan_1' && msg.fanId != null && msg.content === 'Hello' && msg.mediaUrls.length === 1,
        msg
      );
    }

    // POST /sync earnings
    const scrapedAtEarnings = Date.now();
    {
      const body = {
        type: 'earnings',
        scrapedAt: scrapedAtEarnings,
        payload: {
          all: { period: 'all', total: 100, subscriptions: 10, messages: 20, tips: 30, posts: 0, referrals: 0, streams: 0 },
          month: { period: 'month', total: 50, subscriptions: 5, messages: 10, tips: 15, posts: 0, referrals: 0, streams: 0 },
        },
      };
      const r = await httpJson(`${baseUrl}/sync`, { method: 'POST', headers: authz, body });
      push(
        'POST /sync (earnings) => 200',
        r.status === 200 && r.json?.success === true && r.json?.type === 'earnings',
        r
      );
    }

    // Verify earnings persisted
    {
      const periods = await prisma.earning.findMany({
        where: { userId: 1, period: { in: ['all', 'month'] } },
        select: { period: true, total: true, tips: true },
        orderBy: { period: 'asc' },
      });
      const byPeriod = new Map(periods.map((p) => [p.period, p]));
      push(
        'DB: earnings upserted for all/month',
        byPeriod.has('all') && byPeriod.has('month'),
        periods
      );
    }

    // POST /sync analytics
    const scrapedAtAnalytics = Date.now();
    {
      const body = {
        type: 'analytics',
        scrapedAt: scrapedAtAnalytics,
        payload: {
          totalFans: 5,
          activeFans: 4,
          newFansToday: 1,
          newFansWeek: 2,
          newFansMonth: 3,
          profileViews: 10,
          likesReceived: 20,
          messagesReceived: 30,
          messagesSent: 40,
          postsCount: 50,
        },
      };
      const r = await httpJson(`${baseUrl}/sync`, { method: 'POST', headers: authz, body });
      push(
        'POST /sync (analytics) => 200',
        r.status === 200 && r.json?.success === true && r.json?.type === 'analytics',
        r
      );
    }

    // Verify analytics persisted for the day
    {
      const dateOnly = new Date(new Date(scrapedAtAnalytics).toISOString().slice(0, 10));
      const row = await prisma.analytics.findUnique({
        where: { userId_date: { userId: 1, date: dateOnly } },
        select: { totalFans: true, activeFans: true, profileViews: true },
      });
      push(
        'DB: analytics upserted for date',
        !!row && row.totalFans === 5 && row.activeFans === 4 && row.profileViews === 10,
        row
      );
    }

    // GET /status success
    {
      const r = await httpJson(`${baseUrl}/status`, { headers: authz });
      push(
        'GET /status (authed) => 200 + counts',
        r.status === 200 && typeof r.json?.totalFans === 'number' && typeof r.json?.totalMessages === 'number',
        r
      );
    }

    // Verify status counts match DB
    {
      const [fanCount, msgCount] = await Promise.all([
        prisma.fan.count({ where: { userId: 1 } }),
        prisma.message.count({ where: { userId: 1 } }),
      ]);
      const r = await httpJson(`${baseUrl}/status`, { headers: authz });
      push(
        'Status counts match DB counts',
        r.status === 200 && r.json?.totalFans === fanCount && r.json?.totalMessages === msgCount,
        { api: r, db: { fanCount, msgCount } }
      );
    }

    const failed = results.filter((x) => !x.ok);
    console.log('\n--- Smoke test results ---');
    for (const r of results) {
      console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}`);
      if (!r.ok) console.log(JSON.stringify(r.details, null, 2));
    }

    if (failed.length) {
      throw new Error(`${failed.length} smoke test(s) failed`);
    }
  } finally {
    // Stop server
    serverProc.kill();
    await prisma.$disconnect().catch(() => undefined);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

