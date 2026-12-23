import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, type Prisma } from './generated/prisma/client';
import { env } from './env';

export const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL }) });
export type Tx = Prisma.TransactionClient;
export type { Prisma };

export const transaction = <T>(work: (tx: Tx) => Promise<T>) => db.$transaction(work, { timeout: 15_000, maxWait: 10_000 });
