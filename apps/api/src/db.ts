import { PrismaPg } from '@prisma/adapter-pg';
import { attachDatabasePool } from '@vercel/functions';
import { Pool } from 'pg';
import { PrismaClient, type Prisma } from './generated/prisma/client';
import { env } from './env';

const pool = new Pool({ connectionString: env.DATABASE_URL });
// Vercel pauses the API between requests. This closes unused connections before that happens.
if (env.VERCEL) attachDatabasePool(pool);
export const db = new PrismaClient({ adapter: new PrismaPg(pool, { disposeExternalPool: true }) });
export type Tx = Prisma.TransactionClient;
export type { Prisma };

export const transaction = <T>(work: (tx: Tx) => Promise<T>) => db.$transaction(work, { timeout: 15_000, maxWait: 10_000 });
