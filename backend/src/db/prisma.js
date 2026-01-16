const { PrismaClient } = require('@prisma/client');

// Reuse PrismaClient across hot reloads (nodemon) in dev.
// eslint-disable-next-line no-underscore-dangle
const globalForPrisma = globalThis.__prisma || {};

const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    log: process.env.PRISMA_LOG_QUERIES === 'true' ? ['query', 'warn', 'error'] : ['warn', 'error'],
  });

if (process.env.NODE_ENV !== 'production') {
  // eslint-disable-next-line no-underscore-dangle
  globalThis.__prisma = { prisma };
}

module.exports = { prisma };


