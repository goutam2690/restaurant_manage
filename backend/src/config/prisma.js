import { PrismaClient, Prisma } from '@prisma/client';
import { env } from './env.js';

// Serialize Decimal columns as JSON numbers (money values are stored as DECIMAL(10,2)).
Prisma.Decimal.prototype.toJSON = function toJSON() {
  return this.toNumber();
};

const globalForPrisma = globalThis;

export const prisma =
  globalForPrisma.__prisma ||
  new PrismaClient({ log: env.isProd ? ['error'] : ['warn', 'error'] });

if (!env.isProd) globalForPrisma.__prisma = prisma;

export { Prisma };
