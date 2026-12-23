import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import {
  ORDER_STAGES, cancelOrderSchema, detectCategory, disputeSchema, formatDzd, keysOf, orderCode, orderSchema, pageSchema, reviewSchema,
  sampleDecisionSchema, shortName, type AccountSummary, type OrderStage,
} from '@delica/shared';
import { db, transaction, type Prisma, type Tx } from '../db';
import { requireRole } from '../lib/auth';
import { AppError, conflict, invalid, notFound } from '../lib/errors';
import { idempotent, paginate } from '../lib/http';
import { notify } from '../lib/log';
import { mediaUrl, ownMedia } from '../lib/media';
import { lockOrder, markDelivered, refreshReputation, refreshStage, runMatching } from '../lib/orders';
import { disputeDetail, orderDetail, orderInclude, orderSummary, reviewInclude, reviewView } from '../lib/views';
import { idParams } from './shared';

const CLOSED: OrderStage[] = ['completed', 'cancelled'];
const FILTERS = {
  all: {},
  active: { stage: { notIn: CLOSED } },
  samples: { stage: { not: 'cancelled' }, allocations: { some: { response: 'accepted', samples: { some: { status: 'awaiting_review' } } } } },
  tracking: { stage: { in: ['production', 'delivery'] } },
  completed: { stage: 'completed' },
  history: { stage: { in: CLOSED } },
} satisfies Record<string, Prisma.OrderWhereInput>;
const SLA_MS = 48 * 3_600_000;

export const customerRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook('onRequest', requireRole('customer'));

  const findOwn = async (id: string, customerId: string) => {
    const order = await db.order.findFirst({ where: { id, customerId }, select: { id: true } });
    if (!order) throw notFound('This order');
  };
  /** Finds one of the customer's bakery shares, with its order locked. */
  const lockAllocation = async (tx: Tx, id: string, customerId: string) => {
    const found = await tx.allocation.findFirst({ where: { id, order: { customerId } }, select: { orderId: true } });
    if (!found) throw notFound('This order');
    const order = await lockOrder(tx, found.orderId);
    const allocation = await tx.allocation.findUniqueOrThrow({
      where: { id }, include: { business: true, samples: { orderBy: { revision: 'desc' }, take: 1 }, review: true },
    });
    return { order, allocation };
  };

  app.get('/account/summary', async (req): Promise<AccountSummary> => {
    const customerId = req.user.id;
    const count = (where: Prisma.OrderWhereInput) => db.order.count({ where: { customerId, ...where } });
    const [all, active, samples, tracking, completed, reviewsDue, reviews, moments] = await Promise.all([
      count(FILTERS.all), count(FILTERS.active), count(FILTERS.samples), count(FILTERS.tracking), count(FILTERS.completed),
      db.allocation.count({ where: { order: { customerId }, productionStatus: 'delivered', review: null } }),
      db.review.count({ where: { customerId } }), db.review.count({ where: { customerId, photos: { isEmpty: false } } }),
    ]);
    return { all, active, samples, tracking, completed, reviewsDue, reviews, moments };
  });

  app.get('/orders', {
    schema: { querystring: pageSchema.extend({ filter: z.enum(keysOf(FILTERS)).default('all'), stage: z.enum(keysOf(ORDER_STAGES)).optional() }) },
  }, (req) => {
    const where: Prisma.OrderWhereInput = { customerId: req.user.id, AND: [FILTERS[req.query.filter], req.query.stage ? { stage: req.query.stage } : {}] };
    return paginate(
      req.query,
      (page) => db.order.findMany({ where, include: orderInclude, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...page }),
      () => db.order.count({ where }),
      orderSummary,
    );
  });

  app.post('/orders', { schema: { body: orderSchema } }, async (req, reply) => {
    const result = await idempotent(req, 'order:create', async () => {
      const { attachmentIds, preferredBusinessId, categoryId, ...body } = req.body;
      const categories = await db.category.findMany({ where: { active: true } });
      const category = categoryId ? categories.find((c) => c.id === categoryId)
        : detectCategory(`${body.item} ${body.flavors} ${body.decorations}`, categories);
      if (!category) throw invalid('categoryId', 'Choose the type of pastry');
      const files = await ownMedia(req.user.id, attachmentIds, 'attachmentIds', ['photo', 'document']);
      const preferred = preferredBusinessId ? await db.business.findFirst({ where: { id: preferredBusinessId, status: 'approved' } }) : null;
      return transaction(async (tx) => {
        const order = await tx.order.create({
          data: {
            ...body, customerId: req.user.id, categoryId: category.id, preferredId: preferred?.id ?? null, total: body.budgetMax, guests: body.guests ?? null,
            attachments: { create: files.map((f) => ({ url: mediaUrl(f.id), name: f.name, type: f.type })) },
          },
        });
        await runMatching(tx, order, { quantity: order.quantity, amount: order.total, preferredId: order.preferredId });
        await refreshStage(tx, order.id);
        return { id: order.id, code: orderCode(order.number) };
      });
    });
    return reply.status(201).send(result);
  });

  app.get('/orders/:id', { schema: { params: idParams } }, async (req) => {
    await findOwn(req.params.id, req.user.id);
    return orderDetail(req.params.id);
  });

  app.post('/orders/:id/cancel', { schema: { params: idParams, body: cancelOrderSchema } }, async (req) => {
    await findOwn(req.params.id, req.user.id);
    await transaction(async (tx) => {
      const order = await lockOrder(tx, req.params.id);
      const allocations = await tx.allocation.findMany({
        where: { orderId: order.id, response: { in: ['pending', 'accepted'] } }, include: { business: true },
      });
      if (CLOSED.includes(order.stage)) throw conflict('INVALID_TRANSITION', 'This order is already closed.');
      if (allocations.some((a) => a.productionStatus !== 'not_started')) {
        throw conflict('INVALID_TRANSITION', 'Baking has started, so this order can no longer be cancelled. Open a dispute if something is wrong.');
      }
      await tx.order.update({ where: { id: order.id }, data: { stage: 'cancelled', flag: 'none', cancelReason: req.body.reason || null } });
      await notify(tx, allocations.map((a) => a.business.ownerId), {
        type: 'order', title: `${orderCode(order.number)} was cancelled`, body: `The customer cancelled ${order.item}.`, link: '/orders',
      });
    });
    return orderDetail(req.params.id);
  });

  app.post('/samples/:id/decision', { schema: { params: idParams, body: sampleDecisionSchema } }, (req) =>
    idempotent(req, `sample:${req.params.id}`, async () => {
      const { decision, note } = req.body;
      const found = await db.sample.findFirst({ where: { id: req.params.id, allocation: { order: { customerId: req.user.id } } } });
      if (!found) throw notFound('This sample');
      const orderId = await transaction(async (tx) => {
        const { order, allocation } = await lockAllocation(tx, found.allocationId, req.user.id);
        const latest = allocation.samples[0];
        if (order.stage === 'cancelled' || allocation.response !== 'accepted') throw conflict('INVALID_TRANSITION', 'This bakery is no longer on the order.');
        if (latest?.id !== found.id || latest.status !== 'awaiting_review') throw conflict('ALREADY_DECIDED', 'This sample was already reviewed. Refresh to see the latest one.');
        const status = decision === 'approve' ? 'approved' : decision === 'reject' ? 'rejected' : 'needs_modification';
        await tx.sample.update({ where: { id: found.id }, data: { status, customerNote: note || null, reviewedAt: new Date() } });
        const title = { approve: 'Your sample was approved', request_changes: 'The customer asked for a change', reject: 'Your sample was not accepted' }[decision];
        await notify(tx, allocation.business.ownerId, {
          type: 'sample', title, body: note || `${order.item}: you can start baking.`, link: `/orders/${allocation.id}${decision === 'approve' ? '' : '/sample'}`,
        });
        await refreshStage(tx, order.id);
        return order.id;
      });
      return orderDetail(orderId);
    }));

  app.post('/allocations/:id/received', { schema: { params: idParams } }, async (req) => {
    const orderId = await transaction(async (tx) => {
      const { order, allocation } = await lockAllocation(tx, req.params.id, req.user.id);
      if (allocation.response !== 'accepted' || allocation.productionStatus !== 'ready_for_delivery') {
        throw conflict('INVALID_TRANSITION', 'This part of the order is not ready yet.');
      }
      await markDelivered(tx, allocation, 'The customer confirmed they received it.');
      await notify(tx, allocation.business.ownerId, {
        type: 'order', title: `${shortName(req.user.fullName)} received the order`, body: `${allocation.quantity} ${order.unit} · ${formatDzd(allocation.amount)}`, link: '/orders',
      });
      await refreshStage(tx, order.id);
      return order.id;
    });
    return orderDetail(orderId);
  });

  app.get('/me/reviews', { schema: { querystring: pageSchema.extend({ photos: z.stringbool().default(false) }) } }, (req) => {
    const where: Prisma.ReviewWhereInput = { customerId: req.user.id, ...(req.query.photos && { photos: { isEmpty: false } }) };
    return paginate(
      req.query,
      (page) => db.review.findMany({ where, include: reviewInclude, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...page }),
      () => db.review.count({ where }),
      (row) => reviewView(row, req.user.id),
    );
  });

  app.post('/reviews', { schema: { body: reviewSchema } }, async (req, reply) => {
    const { allocationId, photoIds, ...body } = req.body;
    const photos = await ownMedia(req.user.id, photoIds, 'photoIds', ['photo']);
    const review = await transaction(async (tx) => {
      const { order, allocation } = await lockAllocation(tx, allocationId, req.user.id);
      if (allocation.productionStatus !== 'delivered') throw conflict('INVALID_TRANSITION', 'You can review this bakery once its part is delivered.');
      if (allocation.review) throw conflict('ALREADY_REVIEWED', 'You already reviewed this bakery for this order.');
      const created = await tx.review.create({
        data: {
          ...body, allocationId, orderId: order.id, businessId: allocation.businessId, customerId: req.user.id, photos: photos.map((p) => mediaUrl(p.id)),
        },
        include: reviewInclude,
      });
      await refreshReputation(tx, allocation.businessId);
      await notify(tx, allocation.business.ownerId, {
        type: 'review', title: `New ${body.rating}-star review`, body: body.body.slice(0, 140), link: '/feedback',
      });
      return created;
    });
    return reply.status(201).send(reviewView(review, req.user.id));
  });

  app.post('/disputes', { schema: { body: disputeSchema } }, async (req, reply) => {
    const { allocationId, title, claimedAmount, message } = req.body;
    const id = await transaction(async (tx) => {
      const { order, allocation } = await lockAllocation(tx, allocationId, req.user.id);
      if (allocation.response !== 'accepted') throw conflict('INVALID_TRANSITION', 'This bakery did not take part in the order.');
      if (claimedAmount > allocation.amount) throw invalid('claimedAmount', `This bakery's share was ${formatDzd(allocation.amount)}`);
      const open = await tx.dispute.findFirst({ where: { allocationId, status: { not: 'resolved' } } });
      if (open) throw new AppError(409, 'ALREADY_OPEN', 'You already have an open case about this bakery.');
      const dispute = await tx.dispute.create({
        data: {
          orderId: order.id, allocationId, openedById: req.user.id, title, claimedAmount, slaDueAt: new Date(Date.now() + SLA_MS),
          messages: { create: { senderId: req.user.id, body: message } },
        },
      });
      await notify(tx, allocation.business.ownerId, { type: 'dispute', title: `A customer reported a problem: ${title}`, body: message.slice(0, 140), link: `/disputes/${dispute.id}` });
      return dispute.id;
    });
    return reply.status(201).send(await disputeDetail(id, req.user.id));
  });
};
