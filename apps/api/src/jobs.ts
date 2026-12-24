import type { FastifyBaseLogger } from 'fastify';
import { transaction, db } from './db';
import { replaceAllocation, lockOrder, refreshReputation } from './lib/orders';

/** Offers nobody answered go to another bakery. Late disputes are escalated. */
export async function sweep(now = new Date()) {
  const unanswered = await db.allocation.findMany({
    where: { response: 'pending', respondBy: { lt: now }, order: { stage: { not: 'cancelled' } } }, select: { id: true, orderId: true }, take: 100,
  });
  for (const { id, orderId } of unanswered) {
    await transaction(async (tx) => {
      const order = await lockOrder(tx, orderId);
      const allocation = await tx.allocation.findUniqueOrThrow({ where: { id } });
      if (allocation.response !== 'pending' || order.stage === 'cancelled') return;
      await tx.allocation.update({ where: { id }, data: { response: 'expired', respondedAt: now, version: { increment: 1 } } });
      await refreshReputation(tx, allocation.businessId);
      await replaceAllocation(tx, order, allocation);
    });
  }
  await db.dispute.updateMany({ where: { status: { in: ['open', 'under_review'] }, slaDueAt: { lt: now } }, data: { status: 'escalated' } });
  const old = new Date(now.getTime() - 24 * 3_600_000);
  await db.idempotencyKey.deleteMany({ where: { createdAt: { lt: old } } });
  await db.verificationCode.deleteMany({ where: { expiresAt: { lt: old } } });
  await db.session.deleteMany({ where: { expiresAt: { lt: now } } });
}

export const SWEEP_EVERY = 60_000;
let running = false;
/** Runs the sweep, unless the last one is still busy. */
export async function runSweep(log: FastifyBaseLogger) {
  if (running) return;
  running = true;
  await sweep().catch((error: unknown) => log.error(error, 'The background sweep failed'));
  running = false;
}
