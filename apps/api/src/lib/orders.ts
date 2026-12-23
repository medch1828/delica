import {
  MATCH_WEIGHTS, WILAYAS, deriveStage, formatDate, formatDzd, isActive, matchBakeries, orderCode, reputationScore, splitAmount,
} from '@delica/shared';
import type { Tx } from '../db';
import type { Allocation, Order } from '../generated/prisma/client';
import { AppError, conflict, notFound } from './errors';
import { notify } from './log';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const OFFER_MS = 24 * HOUR;
/** Bakeries hand over a little before the customer needs the order. */
const HANDOVER_MS = 3 * HOUR;

/** Every change to an order takes this lock first, so two bakeries answering together cannot conflict. */
export async function lockOrder(tx: Tx, id: string) {
  const [row] = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM orders WHERE id = ${id}::uuid FOR UPDATE`;
  if (!row) throw notFound('This order');
  return tx.order.findUniqueOrThrow({ where: { id }, include: { category: true } });
}

/** Pieces each bakery has already promised in the seven days around a deadline. */
export async function bookedQuantities(tx: Tx, businessIds: string[], deadline: Date) {
  const rows = await tx.allocation.groupBy({
    by: ['businessId'],
    where: {
      businessId: { in: businessIds },
      response: { in: ['pending', 'accepted'] },
      productionStatus: { not: 'delivered' },
      order: { stage: { not: 'cancelled' } },
      deadlineAt: { gte: new Date(deadline.getTime() - 3.5 * DAY), lte: new Date(deadline.getTime() + 3.5 * DAY) },
    },
    _sum: { quantity: true },
  });
  return new Map(rows.map((row) => [row.businessId, row._sum.quantity ?? 0]));
}

interface MatchOptions { quantity: number; amount: number; exclude?: string[]; replaces?: Allocation; preferredId?: string | null }

/** Looks for bakeries and sends them offers. When nobody fits, the order is flagged for an admin instead. */
export async function runMatching(tx: Tx, order: Order, options: MatchOptions) {
  const category = await tx.category.findUniqueOrThrow({ where: { id: order.categoryId } });
  const family = category.parentId ?? category.id;
  const businesses = await tx.business.findMany({
    where: {
      status: 'approved', availability: { not: 'paused' }, id: { notIn: options.exclude ?? [] },
      categories: { some: { category: { OR: [{ id: family }, { parentId: family }] } } },
    },
    include: { categories: true },
  });
  // Locked in a fixed order, so that two orders matched at once cannot promise the same capacity.
  if (businesses.length) {
    await tx.$queryRaw`SELECT id FROM businesses WHERE id = ANY(${businesses.map((b) => b.id)}::uuid[]) ORDER BY id FOR UPDATE`;
  }
  const booked = await bookedQuantities(tx, businesses.map((b) => b.id), order.deadlineAt);
  const place = WILAYAS[order.wilayaCode - 1]!;
  const free = new Map(businesses.map((b) => {
    const capacity = b.availability === 'limited' ? Math.floor(b.weeklyCapacity / 2) : b.weeklyCapacity;
    return [b.id, Math.max(0, capacity - (booked.get(b.id) ?? 0))];
  }));
  const result = matchBakeries(
    { quantity: options.quantity, minBatch: category.minBatch, daysLeft: (order.deadlineAt.getTime() - Date.now()) / DAY, lat: place.lat, lng: place.lng, specialty: category.name, preferredId: options.preferredId },
    businesses.map((b) => ({
      id: b.id, lat: WILAYAS[b.wilayaCode - 1]!.lat, lng: WILAYAS[b.wilayaCode - 1]!.lng,
      level: b.level, ratingAvg: b.ratingAvg, punctualityRate: b.punctualityRate,
      weeklyCapacity: b.weeklyCapacity, available: free.get(b.id)!, minOrder: b.minOrder, leadDays: b.leadDaysMin,
      specialization: b.categories.some((c) => c.categoryId === category.id) || !category.parentId ? 'exact' : 'related',
      delivers: order.fulfilment === 'pickup' || b.wilayaCode === order.wilayaCode || b.deliveryWilayas.includes(order.wilayaCode),
    })),
  );

  await tx.matchingRun.create({
    data: {
      orderId: order.id, replacement: Boolean(options.replaces), quantity: options.quantity, weights: { ...MATCH_WEIGHTS }, outcome: result.outcome,
      candidates: {
        create: result.candidates.map((c) => ({
          businessId: c.id, score: c.score, breakdown: c.breakdown, proposedQty: c.proposedQty, validation: c.validation, reason: c.reason,
          capacity: businesses.find((b) => b.id === c.id)!.weeklyCapacity, available: free.get(c.id)!,
        })),
      },
    },
  });

  const selected = result.candidates.filter((c) => c.validation === 'selected');
  if (selected.length) {
    const amounts = splitAmount(options.amount, selected.map((c) => c.proposedQty));
    for (const [index, candidate] of selected.entries()) {
      await createOffer(tx, order, {
        businessId: candidate.id, quantity: candidate.proposedQty, amount: amounts[index]!, reason: candidate.reason,
        replacesId: index === 0 ? options.replaces?.id : undefined,
      });
    }
  }
  await tx.order.update({ where: { id: order.id }, data: { flag: result.outcome === 'conflict' ? 'capacity_alert' : 'none' } });
}

interface Offer { businessId: string; quantity: number; amount: number; reason: string; replacesId?: string }
export async function createOffer(tx: Tx, order: Order, offer: Offer) {
  const latest = order.deadlineAt.getTime() - HANDOVER_MS;
  const allocation = await tx.allocation.create({
    data: { orderId: order.id, ...offer, deadlineAt: new Date(latest), respondBy: new Date(Math.min(Date.now() + OFFER_MS, latest)) },
    include: { business: true },
  });
  await notify(tx, allocation.business.ownerId, {
    type: 'opportunity', title: `New order: ${offer.quantity} ${order.unit} (${formatDzd(offer.amount)})`,
    body: `${order.item}, due ${formatDate(order.deadlineAt)}`, link: `/opportunities/${allocation.id}`,
  });
  return allocation;
}

/** A bakery is out (declined or did not answer): look for others to bake its share. */
export async function replaceAllocation(tx: Tx, order: Order, allocation: Allocation) {
  const involved = await tx.allocation.findMany({ where: { orderId: order.id }, select: { businessId: true } });
  await runMatching(tx, order, {
    quantity: allocation.quantity, amount: allocation.amount, exclude: involved.map((a) => a.businessId), replaces: allocation,
  });
  await notify(tx, order.customerId, {
    type: 'replacement', title: `We are replacing one bakery for ${orderCode(order.number)}`,
    body: 'One bakery cannot take its share. Your order and price stay the same.', link: `/orders/${order.id}`,
  });
  await refreshStage(tx, order.id);
}

const STAGE_NEWS: Partial<Record<Order['stage'], (order: Order) => { title: string; body: string; link: string }>> = {
  sampling: (o) => ({ title: 'Every bakery has accepted', body: `Sample photos for ${o.item} come next.`, link: `/orders/${o.id}` }),
  production: (o) => ({ title: 'All samples approved', body: `${o.item} is now in production.`, link: `/orders/${o.id}/tracking` }),
  delivery: (o) => ({ title: 'Your order is ready', body: `${o.item} is ready for ${o.fulfilment}.`, link: `/orders/${o.id}/tracking` }),
  completed: (o) => ({ title: 'Your order is complete', body: 'Share a photo and rate each bakery.', link: `/orders/${o.id}/review` }),
};

/** Recalculates the order's stage from its bakeries, and tells the customer when it moved on. */
export async function refreshStage(tx: Tx, orderId: string) {
  const order = await tx.order.findUniqueOrThrow({
    where: { id: orderId }, include: { allocations: { include: { samples: { orderBy: { revision: 'desc' }, take: 1 } } } },
  });
  if (order.stage === 'cancelled') return order;
  const stage = deriveStage(order.quantity, order.allocations.map((a) => ({ ...a, sampleStatus: a.samples[0]?.status ?? null })));
  if (stage === order.stage) return order;
  const news = STAGE_NEWS[stage]?.(order);
  if (news) await notify(tx, order.customerId, { type: 'order', ...news });
  return tx.order.update({ where: { id: orderId }, data: { stage, completedAt: stage === 'completed' ? new Date() : null } });
}

export async function markDelivered(tx: Tx, allocation: Allocation, note = '') {
  await tx.allocation.update({
    where: { id: allocation.id }, data: { productionStatus: 'delivered', deliveredAt: new Date(), version: { increment: 1 } },
  });
  await tx.productionUpdate.create({ data: { allocationId: allocation.id, status: 'delivered', note } });
  await refreshReputation(tx, allocation.businessId);
}

/** Rating, punctuality and the other scores always come from the bakery's real history. */
export async function refreshReputation(tx: Tx, businessId: string) {
  const rating = await tx.review.aggregate({ where: { businessId, visibility: { not: 'removed' } }, _avg: { rating: true }, _count: true });
  const allocations = await tx.allocation.findMany({
    where: { businessId, response: { not: 'pending' } },
    select: { response: true, productionStatus: true, deliveredAt: true, deadlineAt: true, respondedAt: true, order: { select: { stage: true, deadlineAt: true } } },
  });
  const share = (part: number, whole: number) => (whole ? Math.round((part / whole) * 1000) / 10 : 100);
  const accepted = allocations.filter((a) => a.respondedAt && a.response !== 'declined' && a.order.stage !== 'cancelled');
  const delivered = accepted.filter((a) => a.productionStatus === 'delivered');
  const finished = accepted.filter((a) => a.productionStatus === 'delivered' || a.response === 'replaced');
  const answered = allocations.filter((a) => a.response !== 'replaced');
  const rates = {
    ratingAvg: Math.round((rating._avg.rating ?? 0) * 10) / 10,
    completionRate: share(delivered.length, finished.length),
    punctualityRate: share(delivered.filter((a) => a.deliveredAt! <= a.order.deadlineAt).length, delivered.length),
    reliabilityRate: share(answered.filter((a) => a.response === 'accepted').length, answered.length),
  };
  await tx.business.update({
    where: { id: businessId },
    data: { ...rates, ratingCount: rating._count, completedOrders: delivered.length, score: rating._count ? reputationScore(rates) : 0 },
  });
}

/** An admin moves part of an order between bakeries. The new bakeries still have to accept. */
export async function reallocate(tx: Tx, order: Order, moves: { fromAllocationId?: string | null; toBusinessId: string; quantity: number }[]) {
  if (['delivery', 'completed', 'cancelled'].includes(order.stage)) throw conflict('INVALID_TRANSITION', 'This order can no longer be reassigned.');
  const active = (await tx.allocation.findMany({ where: { orderId: order.id }, include: { business: true } })).filter(isActive);
  let missing = order.quantity - active.reduce((sum, a) => sum + a.quantity, 0);
  let unassigned = order.total - active.reduce((sum, a) => sum + a.amount, 0);

  for (const move of moves) {
    const target = await tx.business.findUnique({ where: { id: move.toBusinessId } });
    if (!target || target.status !== 'approved') throw new AppError(422, 'BUSINESS_NOT_APPROVED', 'Choose an approved bakery.');
    if (active.some((a) => a.businessId === target.id)) throw conflict('ALREADY_ASSIGNED', `${target.name} is already baking part of this order.`);
    await tx.$queryRaw`SELECT id FROM businesses WHERE id = ${target.id}::uuid FOR UPDATE`;
    const free = target.weeklyCapacity - ((await bookedQuantities(tx, [target.id], order.deadlineAt)).get(target.id) ?? 0);
    if (move.quantity > free) throw new AppError(422, 'CAPACITY_EXCEEDED', `${target.name} has room for ${Math.max(0, free)} this week, not ${move.quantity}.`);

    let amount: number;
    let replacesId: string | undefined;
    if (move.fromAllocationId) {
      const from = active.find((a) => a.id === move.fromAllocationId);
      if (!from || from.quantity < move.quantity) throw new AppError(422, 'INVALID_QUANTITY', 'That bakery does not have this many pieces to give away.');
      if (from.productionStatus !== 'not_started') throw conflict('INVALID_TRANSITION', `${from.business.name} has already started baking.`);
      const whole = from.quantity === move.quantity;
      amount = whole ? from.amount : Math.round((from.amount * move.quantity) / from.quantity);
      replacesId = whole ? from.id : undefined;
      await tx.allocation.update({
        where: { id: from.id },
        data: whole ? { response: 'replaced', version: { increment: 1 } }
          : { quantity: { decrement: move.quantity }, amount: { decrement: amount }, version: { increment: 1 } },
      });
      from.quantity -= move.quantity;
      from.amount -= amount;
      await notify(tx, from.business.ownerId, {
        type: 'order', title: `${orderCode(order.number)} was changed by Delica`,
        body: whole ? 'This order was given to another bakery.' : `Your share is now ${from.quantity} ${order.unit}.`, link: '/orders',
      });
    } else {
      if (move.quantity > missing) throw new AppError(422, 'INVALID_QUANTITY', `Only ${missing} ${order.unit} still need a bakery.`);
      amount = move.quantity === missing ? unassigned : Math.floor((unassigned * move.quantity) / missing);
      missing -= move.quantity;
      unassigned -= amount;
    }
    await createOffer(tx, order, { businessId: target.id, quantity: move.quantity, amount, reason: 'Chosen by the Delica team for this order.', replacesId });
  }
  if (missing <= 0) await tx.order.update({ where: { id: order.id }, data: { flag: 'none' } });
  await refreshStage(tx, order.id);
}
