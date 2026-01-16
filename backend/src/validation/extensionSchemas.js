const { z } = require('zod');

const isoDateString = z.string().datetime({ offset: true }).or(z.string().datetime()).optional();

const fanSchema = z.object({
  ofId: z.string().min(1),
  username: z.string().min(1),
  displayName: z.string().optional().nullable(),
  avatarUrl: z.string().url().optional().nullable(),
  subscribedAt: isoDateString.nullable(),
  subscriptionPrice: z.number().nonnegative().optional().nullable(),
  isActive: z.boolean().optional().nullable(),
  totalSpent: z.number().nonnegative().optional().nullable(),
  messagesCount: z.number().int().nonnegative().optional().nullable(),
  lastMessageAt: isoDateString.nullable().optional(),
});

const messageSchema = z.object({
  ofMessageId: z.string().min(1),
  fanOfId: z.string().min(1),
  content: z.string().optional().nullable(),
  mediaUrl: z.array(z.string().url()).optional().nullable(),
  price: z.number().nonnegative().optional().nullable(),
  sentAt: z.string().datetime({ offset: true }).or(z.string().datetime()),
  isFromCreator: z.boolean().optional().nullable(),
});

const earningsPeriodSchema = z.object({
  period: z.string().min(1),
  total: z.number().nonnegative().optional().nullable(),
  subscriptions: z.number().nonnegative().optional().nullable(),
  messages: z.number().nonnegative().optional().nullable(),
  tips: z.number().nonnegative().optional().nullable(),
  posts: z.number().nonnegative().optional().nullable(),
  referrals: z.number().nonnegative().optional().nullable(),
  streams: z.number().nonnegative().optional().nullable(),
});

const earningsSchema = z.object({
  all: earningsPeriodSchema.optional(),
  month: earningsPeriodSchema.optional(),
  week: earningsPeriodSchema.optional(),
  day: earningsPeriodSchema.optional(),
}).refine((v) => Object.keys(v).length > 0, { message: 'At least one period is required' });

const analyticsSchema = z.object({
  totalFans: z.number().int().nonnegative().optional().nullable(),
  activeFans: z.number().int().nonnegative().optional().nullable(),
  newFansToday: z.number().int().nonnegative().optional().nullable(),
  newFansWeek: z.number().int().nonnegative().optional().nullable(),
  newFansMonth: z.number().int().nonnegative().optional().nullable(),
  profileViews: z.number().int().nonnegative().optional().nullable(),
  likesReceived: z.number().int().nonnegative().optional().nullable(),
  messagesReceived: z.number().int().nonnegative().optional().nullable(),
  messagesSent: z.number().int().nonnegative().optional().nullable(),
  postsCount: z.number().int().nonnegative().optional().nullable(),
});

const baseSyncSchema = z.object({
  type: z.enum(['fans', 'messages', 'earnings', 'analytics']),
  payload: z.unknown(),
  scrapedAt: z.number().int().nonnegative().optional().nullable(),
});

function parseSyncBody(body) {
  const base = baseSyncSchema.parse(body);

  if (base.type === 'fans') {
    return {
      ...base,
      payload: z.array(fanSchema).parse(base.payload),
    };
  }

  if (base.type === 'messages') {
    return {
      ...base,
      payload: z.array(messageSchema).parse(base.payload),
    };
  }

  if (base.type === 'earnings') {
    return {
      ...base,
      payload: earningsSchema.parse(base.payload),
    };
  }

  return {
    ...base,
    payload: analyticsSchema.parse(base.payload),
  };
}

module.exports = {
  parseSyncBody,
};
