import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import {
  LEVEL_RULES, PRODUCTION_STATUSES, businessSchema, canMoveTo, declineSchema, formatMonth, orderCode, pageSchema, portfolioSchema, productSchema, replySchema,
  sampleSchema, shortName, slugify, statusSchema, wilayaName,
  type BakerDashboard, type BakerOrder, type Earnings, type Opportunity, type OwnerBusiness, type Reputation,
} from '@delica/shared';
import { db, transaction, type Prisma, type Tx } from '../db';
import type { Business } from '../generated/prisma/client';
import { requireRole } from '../lib/auth';
import { monthStart, percentChange } from '../lib/dates';
import { AppError, conflict, invalid, notFound } from '../lib/errors';
import { idempotent, paginate } from '../lib/http';
import { analyse } from '../lib/insights';
import { notify } from '../lib/log';
import { mediaUrl, ownMedia } from '../lib/media';
import { lockOrder, markDelivered, refreshReputation, refreshStage, replaceAllocation } from '../lib/orders';
import { cardInclude, cardView, postInclude, postView, productView, reviewInclude, reviewView, sampleView } from '../lib/views';
import { idParams } from './shared';

const allocationInclude = {
  order: { include: { customer: true, category: { include: { parent: true } }, attachments: true } }, samples: { orderBy: { revision: 'desc' } },
} satisfies Prisma.AllocationInclude;
type Row = Prisma.AllocationGetPayload<{ include: typeof allocationInclude }>;

const opportunityView = (a: Row, bestId?: string): Opportunity => ({
  id: a.id, code: orderCode(a.order.number), item: a.order.item, quantity: a.quantity, unit: a.order.unit, amount: a.amount,
  deadlineAt: a.deadlineAt.toISOString(), respondBy: a.respondBy.toISOString(), area: wilayaName(a.order.wilayaCode),
  imageUrl: a.order.attachments.find((f) => f.type === 'photo')?.url ?? a.order.category.imageUrl ?? a.order.category.parent?.imageUrl ?? null,
  bestMatch: a.id === bestId, version: a.version,
});
const orderView = (a: Row): BakerOrder => {
  const { bestMatch: _, ...base } = opportunityView(a);
  const { order } = a;
  const accepted = a.response === 'accepted';
  return {
    ...base, orderId: order.id, customer: shortName(order.customer.fullName), response: a.response, productionStatus: a.productionStatus, fulfilment: order.fulfilment,
    address: accepted && order.fulfilment === 'delivery' ? order.address : null, phone: accepted ? order.customer.phone : null,
    samples: a.samples.map(sampleView), canStart: a.samples[0]?.status === 'approved',
    sizeWeight: order.sizeWeight, flavors: order.flavors, fillings: order.fillings, colors: order.colors, decorations: order.decorations,
    requirements: order.requirements, instructions: order.instructions,
    attachments: order.attachments.map(({ id, url, name, type }) => ({ id, url, name, type })),
  };
};

export const bakerRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook('onRequest', requireRole('owner'));

  const kitchen = (req: { user: { business: Business | null } }) => {
    if (!req.user.business) throw notFound('Your kitchen');
    return req.user.business;
  };
  const load = async (id: string, businessId: string) => {
    const row = await db.allocation.findFirst({ where: { id, businessId }, include: allocationInclude });
    if (!row) throw notFound('This order');
    return row;
  };
  /** One of this bakery's shares, with its order locked against simultaneous changes. */
  const lock = async (tx: Tx, id: string, businessId: string) => {
    const { orderId } = await load(id, businessId);
    const order = await lockOrder(tx, orderId);
    if (order.stage === 'cancelled') throw conflict('ORDER_CANCELLED', 'The customer cancelled this order.');
    const allocation = await tx.allocation.findUniqueOrThrow({ where: { id }, include: { samples: { orderBy: { revision: 'desc' }, take: 1 } } });
    return { order, allocation };
  };

  // Kitchen profile
  const businessView = async (id: string): Promise<OwnerBusiness> => {
    const b = await db.business.findUniqueOrThrow({
      where: { id }, include: { ...cardInclude, products: { orderBy: { createdAt: 'asc' } } },
    });
    return {
      ...cardView(b), about: b.about, weeklyCapacity: b.weeklyCapacity, minOrder: b.minOrder, leadDaysMin: b.leadDaysMin, leadDaysMax: b.leadDaysMax,
      deliveryInfo: b.deliveryInfo, products: b.products.map(productView), portfolio: [], moments: [],
      wilayaCode: b.wilayaCode, categoryIds: b.categories.map((c) => c.categoryId), registrationNo: b.registrationNo, hasDocument: Boolean(b.documentId),
      deliveryWilayas: b.deliveryWilayas, status: b.status, onboardingStep: b.onboardingStep,
    };
  };
  app.get('/business', (req) => businessView(kitchen(req).id));
  app.patch('/business', { schema: { body: businessSchema } }, async (req) => {
    const current = kitchen(req);
    const { categoryIds, avatarId, coverId, documentId, onboardingStep, ...fields } = req.body;
    const leadMin = fields.leadDaysMin ?? current.leadDaysMin;
    if ((fields.leadDaysMax ?? current.leadDaysMax) < leadMin) throw invalid('leadDaysMax', 'The longest notice must be at least the shortest');
    const [avatar] = avatarId ? await ownMedia(req.user.id, [avatarId], 'avatarId', ['photo']) : [];
    const [cover] = coverId ? await ownMedia(req.user.id, [coverId], 'coverId', ['photo']) : [];
    const [document] = documentId ? await ownMedia(req.user.id, [documentId], 'documentId', ['photo', 'document']) : [];
    if (document && !document.isPrivate) throw invalid('documentId', 'Upload the register document as a private file');
    if (categoryIds && (await db.category.count({ where: { id: { in: categoryIds }, active: true } })) !== new Set(categoryIds).size) {
      throw invalid('categoryIds', 'One of these specialities no longer exists');
    }
    const sending = onboardingStep === 4 && current.status !== 'approved';
    if (sending) {
      const has = await db.businessCategory.count({ where: { businessId: current.id } });
      if (!has && !categoryIds?.length) throw invalid('categoryIds', 'Choose at least one speciality');
      if (!(fields.registrationNo ?? current.registrationNo)) throw invalid('registrationNo', 'Enter your register number');
      if (!document && !current.documentId) throw invalid('documentId', 'Add a photo of your register document');
    }
    // The verified identity cannot change afterwards without a new check.
    const changesIdentity = current.docsVerifiedAt && (document || (fields.registrationNo && fields.registrationNo !== current.registrationNo));
    const renamed = fields.name && fields.name !== current.name && current.status !== 'approved';
    await transaction(async (tx) => {
      await tx.business.update({
        where: { id: current.id },
        data: {
          ...fields, ...(avatar && { avatarUrl: mediaUrl(avatar.id) }), ...(cover && { coverUrl: mediaUrl(cover.id) }), ...(document && { documentId: document.id }),
          ...(renamed && { slug: `${slugify(fields.name!)}-${current.number}` }),
          ...(onboardingStep && { onboardingStep: Math.max(onboardingStep, current.onboardingStep) }),
          ...(sending && current.status === 'rejected' && { status: 'pending', statusReason: null }),
          ...(changesIdentity && { docsVerifiedAt: null }),
          ...(categoryIds && { categories: { deleteMany: {}, create: [...new Set(categoryIds)].map((categoryId) => ({ categoryId })) } }),
        },
      });
    });
    return businessView(current.id);
  });

  app.get('/dashboard', async (req): Promise<BakerDashboard> => {
    const { id: businessId, completedOrders } = kitchen(req);
    const live = { businessId, order: { stage: { not: 'cancelled' } } } satisfies Prisma.AllocationWhereInput;
    const earned = (from: Date, to?: Date) =>
      db.allocation.aggregate({ where: { ...live, productionStatus: 'delivered', deliveredAt: { gte: from, ...(to && { lt: to }) } }, _sum: { amount: true } });
    const [opportunities, active, month, previous] = await Promise.all([
      db.allocation.count({ where: { ...live, response: 'pending', respondBy: { gt: new Date() } } }),
      db.allocation.count({ where: { ...live, response: 'accepted', productionStatus: { not: 'delivered' } } }),
      earned(monthStart()), earned(monthStart(1), monthStart()),
    ]);
    const monthEarnings = month._sum.amount ?? 0;
    return { opportunities, active, completed: completedOrders, monthEarnings, monthChange: percentChange(monthEarnings, previous._sum.amount ?? 0) };
  });

  // Offers
  app.get('/opportunities', async (req): Promise<Opportunity[]> => {
    const businessId = kitchen(req).id;
    const rows = await db.allocation.findMany({
      where: { businessId, response: 'pending', respondBy: { gt: new Date() }, order: { stage: { not: 'cancelled' } } },
      include: allocationInclude, orderBy: { respondBy: 'asc' }, take: 50,
    });
    const scores = await db.matchingCandidate.findMany({
      where: { businessId, validation: 'selected', run: { orderId: { in: rows.map((r) => r.orderId) } } }, include: { run: true }, orderBy: { score: 'desc' }, take: 1,
    });
    const best = rows.find((r) => r.orderId === scores[0]?.run.orderId);
    return rows.map((row) => opportunityView(row, best?.id));
  });

  app.get('/orders', { schema: { querystring: pageSchema.extend({ filter: z.enum(['active', 'completed']).default('active') }) } }, (req) => {
    const where: Prisma.AllocationWhereInput = {
      businessId: kitchen(req).id, response: 'accepted', order: { stage: { not: 'cancelled' } },
      productionStatus: req.query.filter === 'active' ? { not: 'delivered' } : 'delivered',
    };
    const orderBy: Prisma.AllocationOrderByWithRelationInput[] = req.query.filter === 'active' ? [{ deadlineAt: 'asc' }, { id: 'asc' }] : [{ deliveredAt: 'desc' }, { id: 'desc' }];
    return paginate(
      req.query, (page) => db.allocation.findMany({ where, include: allocationInclude, orderBy, ...page }), () => db.allocation.count({ where }), orderView,
    );
  });
  app.get('/orders/:id', { schema: { params: idParams } }, async (req) => orderView(await load(req.params.id, kitchen(req).id)));

  app.post('/orders/:id/accept', { schema: { params: idParams } }, (req) => idempotent(req, `accept:${req.params.id}`, async () => {
    const business = kitchen(req);
    if (business.status !== 'approved') throw new AppError(403, 'BUSINESS_NOT_APPROVED', 'Your kitchen must be approved before you accept orders.');
    await transaction(async (tx) => {
      const { order, allocation } = await lock(tx, req.params.id, business.id);
      if (allocation.response !== 'pending') throw conflict('ALREADY_ANSWERED', 'This offer was already answered.');
      if (allocation.respondBy < new Date()) throw conflict('OFFER_EXPIRED', 'This offer has expired.');
      await tx.allocation.update({ where: { id: allocation.id }, data: { response: 'accepted', respondedAt: new Date(), version: { increment: 1 } } });
      await notify(tx, order.customerId, {
        type: 'order', title: `${business.name} accepted your order`, body: `${allocation.quantity} ${order.unit} of ${order.item}`, link: `/orders/${order.id}`,
      });
      await refreshReputation(tx, business.id);
      await refreshStage(tx, order.id);
    });
    return orderView(await load(req.params.id, business.id));
  }));

  app.post('/orders/:id/decline', { schema: { params: idParams, body: declineSchema } }, (req) => idempotent(req, `decline:${req.params.id}`, async () => {
    const business = kitchen(req);
    await transaction(async (tx) => {
      const { order, allocation } = await lock(tx, req.params.id, business.id);
      if (allocation.response !== 'pending') throw conflict('ALREADY_ANSWERED', 'This offer was already answered.');
      await tx.allocation.update({
        where: { id: allocation.id }, data: { response: 'declined', declineReason: req.body.reason, respondedAt: new Date(), version: { increment: 1 } },
      });
      await refreshReputation(tx, business.id);
      await replaceAllocation(tx, order, allocation);
    });
    return { ok: true };
  }));

  app.post('/orders/:id/status', { schema: { params: idParams, body: statusSchema } }, async (req) => {
    const business = kitchen(req);
    const { status, note, version } = req.body;
    await transaction(async (tx) => {
      const { order, allocation } = await lock(tx, req.params.id, business.id);
      if (allocation.response !== 'accepted') throw conflict('INVALID_TRANSITION', 'Accept this order first.');
      if (allocation.version !== version) throw conflict('VERSION_CONFLICT', 'This order changed on another device. We loaded the latest version.');
      if (!canMoveTo(allocation.productionStatus, status)) {
        throw conflict('INVALID_TRANSITION', `You cannot go from ${PRODUCTION_STATUSES[allocation.productionStatus]} to ${PRODUCTION_STATUSES[status]}.`);
      }
      if (status === 'in_progress' && allocation.samples[0]?.status !== 'approved') {
        throw conflict('SAMPLE_NOT_APPROVED', 'The customer must approve your sample before you start.');
      }
      if (status === 'delivered') {
        await markDelivered(tx, allocation, note);
      } else {
        await tx.allocation.update({ where: { id: allocation.id }, data: { productionStatus: status, version: { increment: 1 } } });
        await tx.productionUpdate.create({ data: { allocationId: allocation.id, status, note } });
      }
      if (status === 'ready_for_delivery') {
        await notify(tx, order.customerId, {
          type: 'order', title: `${business.name}: ready for ${order.fulfilment}`, body: `${allocation.quantity} ${order.unit} of ${order.item}`, link: `/orders/${order.id}/tracking`,
        });
      }
      await refreshStage(tx, order.id);
    });
    return orderView(await load(req.params.id, business.id));
  });

  app.post('/orders/:id/samples', { schema: { params: idParams, body: sampleSchema } }, async (req, reply) => {
    const business = kitchen(req);
    const [media] = await ownMedia(req.user.id, [req.body.mediaId], 'mediaId', ['photo', 'video']);
    await transaction(async (tx) => {
      const { order, allocation } = await lock(tx, req.params.id, business.id);
      const latest = allocation.samples[0];
      if (allocation.response !== 'accepted') throw conflict('INVALID_TRANSITION', 'Accept this order first.');
      if (latest?.status === 'approved') throw conflict('ALREADY_DECIDED', 'The customer already approved your sample.');
      if (latest?.status === 'awaiting_review') throw conflict('INVALID_TRANSITION', 'The customer is still looking at your last sample.');
      const revision = (latest?.revision ?? 0) + 1;
      await tx.sample.create({
        data: {
          allocationId: allocation.id, revision, title: req.body.title || (revision === 1 ? 'First sample' : `Revision ${revision}`), caption: req.body.caption,
          mediaUrl: mediaUrl(media!.id), mediaType: media!.type,
        },
      });
      await notify(tx, order.customerId, {
        type: 'sample', title: `${business.name} sent a sample`, body: 'Look at it and approve it, or ask for a change.', link: `/orders/${order.id}/samples`,
      });
      await refreshStage(tx, order.id);
    });
    return reply.status(201).send(orderView(await load(req.params.id, business.id)));
  });

  // Products
  const productData = async (ownerId: string, { imageId, ...rest }: Partial<z.infer<typeof productSchema>>) => {
    const [image] = imageId ? await ownMedia(ownerId, [imageId], 'imageId', ['photo']) : [];
    return { ...rest, ...(image && { imageUrl: mediaUrl(image.id) }), ...(imageId === null && { imageUrl: null }) };
  };
  const ownProduct = async (id: string, businessId: string) => {
    if (!(await db.product.findFirst({ where: { id, businessId } }))) throw notFound('This product');
  };
  app.post('/products', { schema: { body: productSchema } }, async (req, reply) => {
    const { imageId, ...rest } = req.body;
    const { imageUrl } = await productData(req.user.id, { imageId });
    return reply.status(201).send(productView(await db.product.create({ data: { ...rest, imageUrl: imageUrl ?? null, businessId: kitchen(req).id } })));
  });
  app.patch('/products/:id', { schema: { params: idParams, body: productSchema.partial() } }, async (req) => {
    await ownProduct(req.params.id, kitchen(req).id);
    return productView(await db.product.update({ where: { id: req.params.id }, data: await productData(req.user.id, req.body) }));
  });
  app.delete('/products/:id', { schema: { params: idParams } }, async (req) => {
    await ownProduct(req.params.id, kitchen(req).id);
    await db.product.delete({ where: { id: req.params.id } });
    return { ok: true };
  });

  // Portfolio
  app.get('/portfolio', { schema: { querystring: pageSchema } }, (req) => {
    const where: Prisma.PortfolioPostWhereInput = { businessId: kitchen(req).id, visibility: { not: 'removed' } };
    return paginate(
      req.query,
      (page) => db.portfolioPost.findMany({ where, include: postInclude, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...page }),
      () => db.portfolioPost.count({ where }), postView,
    );
  });
  app.post('/portfolio', { schema: { body: portfolioSchema } }, async (req, reply) => {
    const [media] = await ownMedia(req.user.id, [req.body.mediaId], 'mediaId', ['photo', 'video']);
    const post = await db.portfolioPost.create({
      data: {
        businessId: kitchen(req).id, title: req.body.title, categoryId: req.body.categoryId ?? null, mediaUrl: mediaUrl(media!.id), mediaType: media!.type,
      },
      include: postInclude,
    });
    return reply.status(201).send(postView(post));
  });
  app.delete('/portfolio/:id', { schema: { params: idParams } }, async (req) => {
    const removed = await db.portfolioPost.deleteMany({ where: { id: req.params.id, businessId: kitchen(req).id } });
    if (!removed.count) throw notFound('This photo');
    return { ok: true };
  });

  // Feedback
  app.get('/reviews', { schema: { querystring: pageSchema } }, (req) => {
    const where: Prisma.ReviewWhereInput = { businessId: kitchen(req).id, visibility: 'public' };
    return paginate(
      req.query,
      (page) => db.review.findMany({ where, include: reviewInclude, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...page }),
      () => db.review.count({ where }), (row) => reviewView(row),
    );
  });
  app.put('/reviews/:id/reply', { schema: { params: idParams, body: replySchema } }, async (req) => {
    const review = await db.review.findFirst({ where: { id: req.params.id, businessId: kitchen(req).id, visibility: 'public' } });
    if (!review) throw notFound('This review');
    return reviewView(await db.review.update({ where: { id: review.id }, data: { reply: req.body.reply, repliedAt: new Date() }, include: reviewInclude }));
  });
  app.get('/insights', async (req) => analyse(await db.review.findMany({
    where: { businessId: kitchen(req).id, visibility: 'public' }, select: { body: true }, orderBy: { createdAt: 'desc' }, take: 200,
  })));

  app.get('/earnings', async (req): Promise<Earnings> => {
    const business = kitchen(req);
    const [delivered, reviews] = await Promise.all([
      db.allocation.findMany({ where: { businessId: business.id, productionStatus: 'delivered', deliveredAt: { gte: monthStart(3) } }, select: { amount: true, deliveredAt: true } }),
      db.review.groupBy({ by: ['rating'], where: { businessId: business.id, visibility: { not: 'removed' } }, _count: true }),
    ]);
    const months = [3, 2, 1, 0].map((ago) => {
      const [from, to] = [monthStart(ago), monthStart(ago - 1)];
      const rows = delivered.filter((a) => a.deliveredAt! >= from && a.deliveredAt! < to);
      return { label: formatMonth(new Date(from.getTime() + 86_400_000)), amount: rows.reduce((sum, a) => sum + a.amount, 0), orders: rows.length };
    });
    const [current, previous] = [months[3]!, months[2]!];
    const total = reviews.reduce((sum, r) => sum + r._count, 0);
    const happy = reviews.filter((r) => r.rating >= 4).reduce((sum, r) => sum + r._count, 0);
    return {
      month: current.label, total: current.amount, orders: current.orders, change: percentChange(current.amount, previous.amount),
      trend: months.map(({ label, amount }) => ({ label: label.split(' ')[0]!, amount })),
      scores: {
        rating: business.ratingAvg, completion: business.completionRate, punctuality: business.punctualityRate, reliability: business.reliabilityRate,
        satisfaction: total ? Math.round((happy / total) * 100) : null,
      },
    };
  });

  app.get('/reputation', async (req): Promise<Reputation> => {
    const b = kitchen(req);
    const next = b.level === 'emerging' ? 'trusted' : b.level === 'trusted' ? 'premium' : null;
    const rule = LEVEL_RULES[next ?? 'premium'];
    return {
      level: b.level, score: b.score, next,
      criteria: [
        { label: `Rating of ${rule.rating} or more`, current: b.ratingCount ? `${b.ratingAvg.toFixed(1)} now` : 'No reviews yet', done: b.ratingAvg >= rule.rating },
        { label: `${rule.orders} completed orders`, current: `${b.completedOrders} of ${rule.orders}`, done: b.completedOrders >= rule.orders },
        { label: `${rule.punctuality}% delivered on time`, current: b.completedOrders ? `${Math.round(b.punctualityRate)}% now` : 'No deliveries yet', done: b.completedOrders > 0 && b.punctualityRate >= rule.punctuality },
      ],
    };
  });
};
