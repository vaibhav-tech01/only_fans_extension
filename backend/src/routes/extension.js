const express = require('express');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const { ipKeyGenerator } = require('express-rate-limit');
const crypto = require('crypto');

const { prisma } = require('../db/prisma');
const { Prisma } = require('@prisma/client');
const { authenticateExtension } = require('../middleware/auth');
const { parseSyncBody } = require('../validation/extensionSchemas');

const router = express.Router();

const limiter = rateLimit({
  windowMs: (Number(process.env.EXTENSION_RATE_LIMIT_WINDOW_MINUTES) || 60) * 60 * 1000,
  max: Number(process.env.EXTENSION_RATE_LIMIT_MAX) || 1000,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    // Prefer per-user limiting when authed.
    return req.user?.id ? `user:${req.user.id}` : ipKeyGenerator(req.ip);
  },
});

// Generate a unique extension API key
async function generateUniqueApiKey() {
  let apiKey;
  let exists = true;
  
  while (exists) {
    apiKey = crypto.randomBytes(32).toString('hex');
    const user = await prisma.user.findUnique({
      where: { extensionApiKey: apiKey },
    });
    exists = !!user;
  }
  
  return apiKey;
}

router.get('/ping', (req, res) => {
  res.json({ ok: true });
});

router.post('/signup', limiter, async (req, res) => {
  try {
    const email = req.body.email?.trim();

    if (!email) {
      return res.status(400).json({ error: 'email is required' });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ error: 'Invalid email format' });
    }

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      return res.status(409).json({ error: 'User already exists' });
    }

    // Generate unique extension API key
    const extensionApiKey = await generateUniqueApiKey();

    // Create user with extension API key
    const user = await prisma.user.create({
      data: {
        email,
        extensionApiKey,
        extensionInstalled: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      select: { id: true, email: true, extensionApiKey: true },
    });

    return res.status(201).json({
      success: true,
      user: {
        id: String(user.id),
        email: user.email,
      },
      credentials: {
        userId: String(user.id),
        apiKey: user.extensionApiKey,
      },
    });
  } catch (err) {
    console.error('Signup error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/auth', limiter, async (req, res) => {
  try {
    const userIdRaw = req.body.userId ?? req.body.userid;
    const apiKey = req.body.apiKey;

    if (!userIdRaw || !apiKey) {
      return res.status(400).json({ error: 'userId and apiKey are required' });
    }

    const userId = Number(userIdRaw);
    if (!Number.isFinite(userId)) {
      return res.status(400).json({ error: 'userId must be a number' });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, extensionApiKey: true },
    });

    if (!user || user.extensionApiKey !== apiKey) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const expiresIn = process.env.EXTENSION_JWT_EXPIRES_IN || '30d';
    const token = jwt.sign(
      { userId: user.id, type: 'extension' },
      process.env.EXTENSION_JWT_SECRET,
      { expiresIn }
    );

    // Best-effort: mark installed.
    prisma.user
      .update({
        where: { id: user.id },
        data: { extensionInstalled: true, updatedAt: new Date() },
      })
      .catch(() => undefined);

    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

    return res.json({
      token,
      expiresAt,
      user: { id: String(user.id), email: user.email },
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/sync', authenticateExtension, limiter, async (req, res) => {
  try {
    const parsed = parseSyncBody(req.body);
    const userId = req.user.id;

    const scrapedAtMs = parsed.scrapedAt ? Number(parsed.scrapedAt) : Date.now();
    const scrapedAtTs = new Date(scrapedAtMs);

    let processed = 0;
    let created = 0;
    let updated = 0;

    await prisma.$transaction(async (tx) => {
      if (parsed.type === 'fans') {
        const ofIds = parsed.payload.map((f) => String(f.ofId));
        const existing = await tx.fan.findMany({
          where: { userId, ofId: { in: ofIds } },
          select: { ofId: true },
        });
        const existingSet = new Set(existing.map((r) => r.ofId));

        for (const fan of parsed.payload) {
          processed += 1;
          const ofId = String(fan.ofId);
          if (existingSet.has(ofId)) updated += 1;
          else created += 1;

          await tx.fan.upsert({
            where: { userId_ofId: { userId, ofId } },
            create: {
              userId,
              ofId,
              username: fan.username,
              displayName: fan.displayName ?? null,
              avatarUrl: fan.avatarUrl ?? null,
              subscribedAt: fan.subscribedAt ? new Date(fan.subscribedAt) : null,
              subscriptionPrice:
                fan.subscriptionPrice == null ? null : new Prisma.Decimal(String(fan.subscriptionPrice)),
              isActive: fan.isActive ?? null,
              totalSpent: fan.totalSpent == null ? null : new Prisma.Decimal(String(fan.totalSpent)),
              messagesCount: fan.messagesCount ?? null,
              lastMessageAt: fan.lastMessageAt ? new Date(fan.lastMessageAt) : null,
              updatedAt: new Date(),
            },
            update: {
              username: fan.username,
              displayName: fan.displayName ?? null,
              avatarUrl: fan.avatarUrl ?? null,
              subscribedAt: fan.subscribedAt ? new Date(fan.subscribedAt) : null,
              subscriptionPrice:
                fan.subscriptionPrice == null ? null : new Prisma.Decimal(String(fan.subscriptionPrice)),
              isActive: fan.isActive ?? null,
              totalSpent: fan.totalSpent == null ? null : new Prisma.Decimal(String(fan.totalSpent)),
              messagesCount: fan.messagesCount ?? null,
              lastMessageAt: fan.lastMessageAt ? new Date(fan.lastMessageAt) : null,
              updatedAt: new Date(),
            },
          });
        }

        await tx.user.update({
          where: { id: userId },
          data: { lastFanSync: scrapedAtTs, updatedAt: new Date() },
        });
      }

      if (parsed.type === 'messages') {
        const ofMessageIds = parsed.payload.map((m) => String(m.ofMessageId));
        const existing = await tx.message.findMany({
          where: { userId, ofMessageId: { in: ofMessageIds } },
          select: { ofMessageId: true },
        });
        const existingSet = new Set(existing.map((r) => r.ofMessageId));

        // Resolve fanId in one query where possible.
        const fanOfIds = [...new Set(parsed.payload.map((m) => String(m.fanOfId)).filter(Boolean))];
        const fans = fanOfIds.length
          ? await tx.fan.findMany({
              where: { userId, ofId: { in: fanOfIds } },
              select: { id: true, ofId: true },
            })
          : [];
        const fanIdByOfId = new Map(fans.map((f) => [f.ofId, f.id]));

        for (const msg of parsed.payload) {
          processed += 1;
          const ofMessageId = String(msg.ofMessageId);
          if (existingSet.has(ofMessageId)) updated += 1;
          else created += 1;

          const fanOfId = String(msg.fanOfId);
          const fanId = fanIdByOfId.get(fanOfId) ?? null;
          const mediaUrls = Array.isArray(msg.mediaUrl) ? msg.mediaUrl : msg.mediaUrl ? [msg.mediaUrl] : [];

          await tx.message.upsert({
            where: { userId_ofMessageId: { userId, ofMessageId } },
            create: {
              userId,
              fanId,
              ofMessageId,
              fanOfId,
              content: msg.content ?? null,
              mediaUrls,
              price: msg.price == null ? null : new Prisma.Decimal(String(msg.price)),
              sentAt: msg.sentAt ? new Date(msg.sentAt) : null,
              isFromCreator: msg.isFromCreator ?? null,
            },
            update: {
              fanId,
              fanOfId,
              content: msg.content ?? null,
              mediaUrls,
              price: msg.price == null ? null : new Prisma.Decimal(String(msg.price)),
              sentAt: msg.sentAt ? new Date(msg.sentAt) : null,
              isFromCreator: msg.isFromCreator ?? null,
            },
          });
        }

        await tx.user.update({
          where: { id: userId },
          data: { lastMessageSync: scrapedAtTs, updatedAt: new Date() },
        });
      }

      if (parsed.type === 'earnings') {
        const periods = ['all', 'month', 'week', 'day'];
        const existing = await tx.earning.findMany({
          where: { userId, period: { in: periods } },
          select: { period: true },
        });
        const existingSet = new Set(existing.map((r) => r.period));

        for (const period of periods) {
          const data = parsed.payload[period];
          if (!data) continue;

          processed += 1;
          if (existingSet.has(period)) updated += 1;
          else created += 1;

          await tx.earning.upsert({
            where: { userId_period: { userId, period } },
            create: {
              userId,
              period,
              total: data.total == null ? null : new Prisma.Decimal(String(data.total)),
              subscriptions: data.subscriptions == null ? null : new Prisma.Decimal(String(data.subscriptions)),
              messages: data.messages == null ? null : new Prisma.Decimal(String(data.messages)),
              tips: data.tips == null ? null : new Prisma.Decimal(String(data.tips)),
              posts: data.posts == null ? null : new Prisma.Decimal(String(data.posts)),
              referrals: data.referrals == null ? null : new Prisma.Decimal(String(data.referrals)),
              streams: data.streams == null ? null : new Prisma.Decimal(String(data.streams)),
              updatedAt: new Date(),
            },
            update: {
              total: data.total == null ? null : new Prisma.Decimal(String(data.total)),
              subscriptions: data.subscriptions == null ? null : new Prisma.Decimal(String(data.subscriptions)),
              messages: data.messages == null ? null : new Prisma.Decimal(String(data.messages)),
              tips: data.tips == null ? null : new Prisma.Decimal(String(data.tips)),
              posts: data.posts == null ? null : new Prisma.Decimal(String(data.posts)),
              referrals: data.referrals == null ? null : new Prisma.Decimal(String(data.referrals)),
              streams: data.streams == null ? null : new Prisma.Decimal(String(data.streams)),
              updatedAt: new Date(),
            },
          });
        }

        await tx.user.update({
          where: { id: userId },
          data: { lastEarningsSync: scrapedAtTs, updatedAt: new Date() },
        });
      }

      if (parsed.type === 'analytics') {
        processed += 1;

        // Store per-day snapshot
        const dateOnly = new Date(new Date(scrapedAtMs).toISOString().slice(0, 10));
        const existing = await tx.analytics.findUnique({
          where: { userId_date: { userId, date: dateOnly } },
          select: { id: true },
        });
        if (existing) updated += 1;
        else created += 1;

        await tx.analytics.upsert({
          where: { userId_date: { userId, date: dateOnly } },
          create: {
            userId,
            date: dateOnly,
            totalFans: parsed.payload.totalFans ?? null,
            activeFans: parsed.payload.activeFans ?? null,
            newFansToday: parsed.payload.newFansToday ?? null,
            newFansWeek: parsed.payload.newFansWeek ?? null,
            newFansMonth: parsed.payload.newFansMonth ?? null,
            profileViews: parsed.payload.profileViews ?? null,
            likesReceived: parsed.payload.likesReceived ?? null,
            messagesReceived: parsed.payload.messagesReceived ?? null,
            messagesSent: parsed.payload.messagesSent ?? null,
            postsCount: parsed.payload.postsCount ?? null,
          },
          update: {
            totalFans: parsed.payload.totalFans ?? null,
            activeFans: parsed.payload.activeFans ?? null,
            newFansToday: parsed.payload.newFansToday ?? null,
            newFansWeek: parsed.payload.newFansWeek ?? null,
            newFansMonth: parsed.payload.newFansMonth ?? null,
            profileViews: parsed.payload.profileViews ?? null,
            likesReceived: parsed.payload.likesReceived ?? null,
            messagesReceived: parsed.payload.messagesReceived ?? null,
            messagesSent: parsed.payload.messagesSent ?? null,
            postsCount: parsed.payload.postsCount ?? null,
          },
        });

        await tx.user.update({
          where: { id: userId },
          data: { lastAnalyticsSync: scrapedAtTs, updatedAt: new Date() },
        });
      }
    });

    return res.json({
      success: true,
      type: parsed.type,
      processed,
      created,
      updated,
    });
  } catch (err) {
    // Zod validation errors are very noisy; keep response usable.
    if (err?.name === 'ZodError') {
      return res.status(400).json({ error: 'Invalid payload', details: err.errors });
    }

    return res.status(500).json({ error: err.message });
  }
});

router.get('/status', authenticateExtension, limiter, async (req, res) => {
  try {
    const userId = req.user.id;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        lastFanSync: true,
        lastMessageSync: true,
        lastEarningsSync: true,
        lastAnalyticsSync: true,
      },
    });

    const [fansCount, msgCount] = await Promise.all([
      prisma.fan.count({ where: { userId } }),
      prisma.message.count({ where: { userId } }),
    ]);

    return res.json({
      lastFanSync: user?.lastFanSync ?? null,
      lastMessageSync: user?.lastMessageSync ?? null,
      lastEarningsSync: user?.lastEarningsSync ?? null,
      lastAnalyticsSync: user?.lastAnalyticsSync ?? null,
      totalFans: fansCount ?? 0,
      totalMessages: msgCount ?? 0,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;
