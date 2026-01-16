function toNullableNumber(v) {
  if (v == null) return null;
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return null;
  return n;
}

function toNullableInt(v) {
  const n = toNullableNumber(v);
  if (n == null) return null;
  return Math.trunc(n);
}

function toNullableBool(v) {
  if (v == null) return null;
  if (typeof v === 'boolean') return v;
  if (v === 'true' || v === '1' || v === 1) return true;
  if (v === 'false' || v === '0' || v === 0) return false;
  return null;
}

function toNullableIso(v) {
  if (v == null || v === '') return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function asUrlArray(v) {
  if (!v) return null;
  if (Array.isArray(v)) return v.filter(Boolean);
  return [String(v)].filter(Boolean);
}

function transformFans(rawFans) {
  if (!Array.isArray(rawFans)) return [];
  return rawFans
    .map((f) => ({
      ofId: String(f.ofId || '').trim(),
      username: String(f.username || '').trim(),
      displayName: f.displayName == null ? null : String(f.displayName),
      avatarUrl: f.avatarUrl == null || f.avatarUrl === '' ? null : String(f.avatarUrl),
      subscribedAt: toNullableIso(f.subscribedAt),
      subscriptionPrice: toNullableNumber(f.subscriptionPrice),
      isActive: toNullableBool(f.isActive),
      totalSpent: toNullableNumber(f.totalSpent),
      messagesCount: toNullableInt(f.messagesCount),
      lastMessageAt: toNullableIso(f.lastMessageAt),
    }))
    .filter((f) => f.ofId && f.username);
}

function transformMessages(rawMessages) {
  if (!Array.isArray(rawMessages)) return [];
  return rawMessages
    .map((m) => ({
      ofMessageId: String(m.ofMessageId || '').trim(),
      fanOfId: String(m.fanOfId || '').trim(),
      content: m.content == null ? null : String(m.content),
      mediaUrl: asUrlArray(m.mediaUrl),
      price: toNullableNumber(m.price),
      sentAt: m.sentAt ? String(m.sentAt) : new Date().toISOString(),
      isFromCreator: toNullableBool(m.isFromCreator),
    }))
    .filter((m) => m.ofMessageId && m.fanOfId && m.sentAt);
}

function transformEarnings(raw) {
  const periods = ['all', 'month', 'week', 'day'];
  const out = {};
  for (const p of periods) {
    const d = raw?.[p];
    if (!d) continue;
    out[p] = {
      period: String(d.period || p),
      total: toNullableNumber(d.total),
      subscriptions: toNullableNumber(d.subscriptions),
      messages: toNullableNumber(d.messages),
      tips: toNullableNumber(d.tips),
      posts: toNullableNumber(d.posts),
      referrals: toNullableNumber(d.referrals),
      streams: toNullableNumber(d.streams),
    };
  }
  return out;
}

function transformAnalytics(raw) {
  // Best-effort mapping from current scraper output.
  const totalFans = toNullableInt(raw?.subscribers);
  const profileViews = toNullableInt(raw?.views);
  const likesReceived = toNullableInt(raw?.likes);
  const postsCount = toNullableInt(raw?.posts);

  const newFansToday = toNullableInt(raw?.growth?.newSubscribers);

  return {
    totalFans,
    activeFans: null,
    newFansToday,
    newFansWeek: null,
    newFansMonth: null,
    profileViews,
    likesReceived,
    messagesReceived: null,
    messagesSent: null,
    postsCount,
  };
}

if (typeof self !== 'undefined') {
  self.PayloadTransformers = {
    transformFans,
    transformMessages,
    transformEarnings,
    transformAnalytics,
  };
}

