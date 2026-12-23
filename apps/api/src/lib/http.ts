import type { FastifyRequest } from 'fastify';
import type { Page } from '@delica/shared';
import { db, type Prisma } from '../db';
import { AppError, conflict, isUniqueError } from './errors';

interface PageArgs { take: number; skip?: number; cursor?: { id: string } }

/** Cursor pagination. `find` must end its ordering with the id so that pages never overlap. */
export async function paginate<Row extends { id: string }, View>(
  query: { limit: number; cursor?: string },
  find: (args: PageArgs) => Promise<Row[]>,
  count: () => Promise<number>,
  view: (row: Row) => View,
): Promise<Page<View>> {
  const [rows, total] = await Promise.all([
    find({ take: query.limit + 1, ...(query.cursor && { cursor: { id: query.cursor }, skip: 1 }) }),
    count(),
  ]);
  const page = rows.slice(0, query.limit);
  return { data: page.map(view), nextCursor: rows.length > query.limit ? page.at(-1)!.id : null, total };
}

/** Runs `work` once per Idempotency-Key. A retry gets the first answer back instead of doing it twice. */
export async function idempotent<T>(req: FastifyRequest, scope: string, work: () => Promise<T>): Promise<T> {
  const key = req.headers['idempotency-key'];
  if (typeof key !== 'string') return work();
  if (key.length < 8 || key.length > 100) throw new AppError(400, 'VALIDATION_FAILED', 'Idempotency-Key must be 8 to 100 characters.');
  const userId = req.user.id;
  const where = { userId_key: { userId, key } };
  try {
    await db.idempotencyKey.create({ data: { userId, key, scope } });
  } catch (error) {
    if (!isUniqueError(error)) throw error;
    const existing = await db.idempotencyKey.findUnique({ where });
    if (existing && existing.scope !== scope) throw conflict('IDEMPOTENCY_KEY_REUSED', 'This Idempotency-Key was used for another request.');
    if (!existing?.response) throw conflict('IN_PROGRESS', 'This request is already being processed.');
    return existing.response as T;
  }
  try {
    const result = await work();
    await db.idempotencyKey.update({ where, data: { response: JSON.parse(JSON.stringify(result)) as Prisma.InputJsonValue } });
    return result;
  } catch (error) {
    await db.idempotencyKey.delete({ where }).catch(() => undefined);
    throw error;
  }
}
