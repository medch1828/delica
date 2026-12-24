import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import {
  AUDIENCES, DISPUTE_OUTCOMES, DISPUTE_STATUSES, LEVELS, ORDER_STAGES, announcementSchema, businessActionSchema, businessCode, categorySchema,
  customerActionSchema, customerCode, decisionSchema, disputeCode, formatDzd, interveneSchema, keysOf, levelSchema, messageSchema, orderCode, pageSchema,
  reportActionSchema, reviewCode, slugify, wilayaName,
  type AdminBusiness, type AdminCounts, type AdminCustomer, type AdminMatchingRun, type AdminOverview, type AdminReport, type Analytics, type AnnouncementView,
  type AuditView, type LevelChangeView,
} from '@delica/shared';
import { db, transaction, type Prisma } from '../db';
import { endAllSessions, requireRole, sendCode } from '../lib/auth';
import { daysAgo, percentChange } from '../lib/dates';
import { AppError, conflict, forbidden, invalid, notFound } from '../lib/errors';
import { paginate } from '../lib/http';
import { audit, notify } from '../lib/log';
import { mediaUrl } from '../lib/media';
import { keepShared } from '../lib/demo';
import { bookedQuantities, lockOrder, reallocate, refreshReputation, replaceAllocation } from '../lib/orders';
import {
  candidateInclude, candidateView, categoryTree, disputeDetail, disputeInclude, disputeSummary, orderDetail, orderInclude, orderSummary, postInclude,
  postView, reviewInclude, reviewView,
} from '../lib/views';
import { idParams } from './shared';

const DAY = 86_400_000;
const iso = (date: Date) => date.toISOString();
const contains = (q: string) => ({ contains: q, mode: 'insensitive' as const });
/** Reads the number out of codes such as ALG-4821 or BO-3001. */
const codeNumber = (q: string) => {
  const digits = q.match(/^(?:[a-z]+-)?(\d{1,9})$/i)?.[1];
  return digits ? Number(digits) : null;
};
const search = pageSchema.extend({ q: z.string().trim().max(100).optional() });

export const adminRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook('onRequest', requireRole('admin', 'lead_admin'));
  const leadOnly = (req: { user: { role: string } }) => {
    if (req.user.role !== 'lead_admin') throw forbidden('Only a lead admin can do this.');
  };

  app.get('/counts', async (): Promise<AdminCounts> => {
    const [pendingBusinesses, matching, disputes, businesses, targets] = await Promise.all([
      db.business.count({ where: { status: 'pending', onboardingStep: 4 } }),
      db.order.count({ where: { flag: 'capacity_alert', stage: { not: 'cancelled' } } }),
      db.dispute.count({ where: { status: { not: 'resolved' } } }),
      db.business.groupBy({ by: ['status'], _count: true }), db.contentReport.groupBy({ by: ['target'], where: { status: 'queued' }, _count: true }),
    ]);
    return {
      pendingBusinesses, matching, disputes, reports: targets.reduce((sum, t) => sum + t._count, 0),
      businesses: Object.fromEntries(businesses.map((b) => [b.status, b._count])), reportTargets: Object.fromEntries(targets.map((t) => [t.target, t._count])),
    };
  });

  app.get('/overview', async (): Promise<AdminOverview> => {
    const customer = { role: 'customer' } as const;
    const latest = { orderBy: { createdAt: 'desc' }, take: 6 } as const;
    const [customers, before, owners, activeBusinesses, accepting, pending, pendingDocs, orders, businesses, disputes, reports] = await Promise.all([
      db.user.count({ where: customer }), db.user.count({ where: { ...customer, createdAt: { lt: daysAgo(30) } } }),
      db.user.count({ where: { role: 'owner' } }), db.business.count({ where: { status: 'approved' } }),
      db.business.count({ where: { status: 'approved', availability: { not: 'paused' } } }),
      db.business.count({ where: { status: 'pending', onboardingStep: 4 } }), db.business.count({ where: { status: 'pending', onboardingStep: 4, docsVerifiedAt: null } }),
      db.order.findMany({ ...latest, include: { customer: true } }), db.business.findMany({ ...latest, where: { onboardingStep: 4 } }),
      db.dispute.findMany({ ...latest, include: disputeInclude }),
      db.contentReport.findMany({ ...latest, include: { review: { include: { business: true } }, post: { include: { business: true } } } }),
    ]);
    const activity: AdminOverview['activity'] = [
      ...orders.map((o) => ({
        id: o.id, event: o.flag === 'capacity_alert' ? 'Matching conflict' : 'Order placed', entity: `${orderCode(o.number)} · ${o.item}`, wilaya: wilayaName(o.wilayaCode),
        status: o.flag === 'capacity_alert' ? 'Needs action' : ORDER_STAGES[o.stage], at: iso(o.createdAt),
        tone: o.flag === 'capacity_alert' || o.stage === 'cancelled' ? 'danger' as const : o.stage === 'completed' ? 'success' as const : 'warning' as const,
      })),
      ...businesses.map((b) => ({
        id: b.id, event: 'New bakery', entity: b.name, wilaya: wilayaName(b.wilayaCode), at: iso(b.createdAt),
        status: { pending: 'Pending', approved: 'Approved', rejected: 'Rejected', suspended: 'Suspended' }[b.status],
        tone: b.status === 'approved' ? 'success' as const : b.status === 'pending' ? 'warning' as const : 'danger' as const,
      })),
      ...disputes.map((d) => ({
        id: d.id, event: 'Dispute opened', entity: `${disputeCode(d.number)} · ${d.title}`, wilaya: wilayaName(d.order.wilayaCode), at: iso(d.createdAt),
        status: DISPUTE_STATUSES[d.status], tone: d.status === 'resolved' ? 'success' as const : 'danger' as const,
      })),
      ...reports.map((r) => {
        const business = r.review?.business ?? r.post?.business;
        return {
          id: r.id, event: 'Content reported', entity: `${business?.name ?? 'Removed content'} · ${r.reason}`, wilaya: wilayaName(business?.wilayaCode), at: iso(r.createdAt),
          status: r.status === 'queued' ? 'In queue' : 'Handled', tone: r.status === 'queued' ? 'warning' as const : 'success' as const,
        };
      }),
    ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8);
    return {
      customers, customersChange: percentChange(customers, before), owners, activeBusinesses, pending, pendingDocs, activity,
      acceptingShare: activeBusinesses ? Math.round((accepting / activeBusinesses) * 100) : 0,
    };
  });

  // Bakeries
  const businessInclude = {
    owner: true, categories: { include: { category: true } }, _count: { select: { posts: true } },
  } satisfies Prisma.BusinessInclude;
  type BusinessRow = Prisma.BusinessGetPayload<{ include: typeof businessInclude }>;
  const withCapacity = async (rows: BusinessRow[]) => {
    const booked = await bookedQuantities(db, rows.map((b) => b.id), new Date(Date.now() + 3.5 * DAY));
    return (b: BusinessRow): AdminBusiness => ({
      id: b.id, code: businessCode(b.number), name: b.name, slug: b.slug, owner: b.owner.fullName, phone: b.owner.phone, email: b.owner.email,
      wilaya: wilayaName(b.wilayaCode), area: b.area, weeklyCapacity: b.weeklyCapacity, available: Math.max(0, b.weeklyCapacity - (booked.get(b.id) ?? 0)),
      status: b.status, level: b.level, registrationNo: b.registrationNo, documentUrl: b.documentId && mediaUrl(b.documentId), docsVerified: Boolean(b.docsVerifiedAt),
      delivery: b.deliveryWilayas.map((code) => wilayaName(code)), specialties: b.categories.map((c) => c.category.name), portfolio: b._count.posts,
      ratingAvg: b.ratingAvg, ratingCount: b.ratingCount, onboarded: b.onboardingStep === 4, updatedAt: iso(b.updatedAt), score: b.score,
      completionRate: b.completionRate, punctualityRate: b.punctualityRate, reliabilityRate: b.reliabilityRate, completedOrders: b.completedOrders,
    });
  };
  const listBusinesses = async (query: { limit: number; cursor?: string }, where: Prisma.BusinessWhereInput, orderBy: Prisma.BusinessOrderByWithRelationInput[]) => {
    const page = await paginate(query, (args) => db.business.findMany({ where, include: businessInclude, orderBy, ...args }), () => db.business.count({ where }), (row) => row);
    return { ...page, data: page.data.map(await withCapacity(page.data)) };
  };
  const oneBusiness = async (id: string) => {
    const row = await db.business.findUniqueOrThrow({ where: { id }, include: businessInclude });
    return (await withCapacity([row]))(row);
  };

  app.get('/businesses', {
    schema: { querystring: search.extend({ status: z.enum(['pending', 'approved', 'rejected', 'suspended']).optional() }) },
  }, (req) => {
    const { q, status } = req.query;
    const number = q && codeNumber(q);
    return listBusinesses(req.query, {
      ...(status && { status }),
      ...(q && { OR: [{ name: contains(q) }, { area: contains(q) }, { owner: { fullName: contains(q) } }, { wilaya: { name: contains(q) } }, { registrationNo: contains(q) }, ...(number ? [{ number }] : [])] }),
    }, [{ createdAt: 'desc' }, { id: 'desc' }]);
  });
  app.get('/businesses/:id', { schema: { params: idParams } }, async (req) => {
    if (!(await db.business.count({ where: { id: req.params.id } }))) throw notFound('This bakery');
    return oneBusiness(req.params.id);
  });

  app.post('/businesses/:id/action', { schema: { params: idParams, body: businessActionSchema } }, async (req) => {
    const { action, reason } = req.body;
    const business = await db.business.findUnique({ where: { id: req.params.id }, include: { owner: true } });
    if (!business) throw notFound('This bakery');
    if (action === 'suspend') keepShared(business.owner);
    const allowed = {
      verify_docs: !business.docsVerifiedAt && Boolean(business.documentId), approve: ['pending', 'rejected'].includes(business.status), reject: business.status === 'pending',
      suspend: business.status === 'approved', reinstate: business.status === 'suspended',
    }[action];
    if (!allowed) throw conflict('INVALID_TRANSITION', action === 'verify_docs' ? 'There is no document waiting for a check.' : `This bakery is ${business.status}, so this cannot be done.`);
    if (action === 'approve' && (!business.docsVerifiedAt || business.onboardingStep < 4)) {
      throw new AppError(422, 'DOCS_NOT_VERIFIED', 'Verify the register document before approving.');
    }
    const status = { verify_docs: business.status, approve: 'approved', reject: 'rejected', suspend: 'suspended', reinstate: 'approved' }[action] as typeof business.status;
    await transaction(async (tx) => {
      await tx.business.update({
        where: { id: business.id },
        data: action === 'verify_docs' ? { docsVerifiedAt: new Date() } : { status, statusReason: status === 'approved' ? null : reason },
      });
      const news = {
        verify_docs: 'Your register document was verified', approve: 'Your kitchen is approved. You can now receive orders.', reject: 'Your registration needs changes',
        suspend: 'Your kitchen was suspended', reinstate: 'Your kitchen is active again',
      }[action];
      await notify(tx, business.ownerId, { type: 'account', title: news, body: status === 'approved' || action === 'verify_docs' ? '' : reason, link: '/' });
      await audit(tx, req.user.id, {
        action: `business.${action}`, targetType: 'business', targetId: business.id, targetLabel: `${businessCode(business.number)} · ${business.name}`, reason,
        before: { status: business.status, docsVerified: Boolean(business.docsVerifiedAt) }, after: { status, docsVerified: action === 'verify_docs' || Boolean(business.docsVerifiedAt) },
      });
    });
    if (action === 'suspend') {
      // Offers this bakery has not answered go to someone else. Accepted work stays visible until an admin moves it.
      const pending = await db.allocation.findMany({ where: { businessId: business.id, response: 'pending', order: { stage: { not: 'cancelled' } } } });
      for (const offer of pending) {
        await transaction(async (tx) => {
          const order = await lockOrder(tx, offer.orderId);
          const changed = await tx.allocation.updateMany({ where: { id: offer.id, response: 'pending' }, data: { response: 'expired', version: { increment: 1 } } });
          if (changed.count && order.stage !== 'cancelled') await replaceAllocation(tx, order, offer);
        });
      }
    }
    return oneBusiness(business.id);
  });

  app.post('/businesses/:id/level', { schema: { params: idParams, body: levelSchema } }, async (req) => {
    const { level, reason } = req.body;
    const business = await db.business.findUnique({ where: { id: req.params.id } });
    if (!business) throw notFound('This bakery');
    if (business.level === level) throw invalid('level', `This bakery is already ${LEVELS[level]}`);
    await transaction(async (tx) => {
      await tx.business.update({ where: { id: business.id }, data: { level } });
      await tx.levelChange.create({ data: { businessId: business.id, from: business.level, to: level, adminId: req.user.id, reason } });
      await notify(tx, business.ownerId, { type: 'reputation', title: `Your level is now ${LEVELS[level]}`, body: reason, link: '/reputation' });
      await audit(tx, req.user.id, {
        action: 'business.level', targetType: 'business', targetId: business.id, targetLabel: `${businessCode(business.number)} · ${business.name}`, reason,
        before: { level: business.level }, after: { level },
      });
    });
    return oneBusiness(business.id);
  });
  app.get('/reputation', { schema: { querystring: search.extend({ level: z.enum(keysOf(LEVELS)).optional() }) } }, (req) =>
    listBusinesses(req.query, { status: 'approved', ...(req.query.level && { level: req.query.level }), ...(req.query.q && { name: contains(req.query.q) }) }, [{ score: 'desc' }, { ratingCount: 'desc' }, { id: 'asc' }]));
  app.get('/level-changes', { schema: { querystring: pageSchema } }, (req) => paginate(
    req.query,
    (page) => db.levelChange.findMany({ include: { business: true, admin: true }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...page }),
    () => db.levelChange.count(),
    (c): LevelChangeView => ({ id: c.id, business: c.business.name, from: c.from, to: c.to, admin: c.admin.fullName, reason: c.reason, createdAt: iso(c.createdAt) }),
  ));

  // Customers
  const customerInclude = {
    orders: { orderBy: { createdAt: 'desc' }, include: { allocations: { where: { response: { in: ['pending', 'accepted'] } }, include: { business: true } } } }, disputesOpened: true,
  } satisfies Prisma.UserInclude;
  const customerView = (u: Prisma.UserGetPayload<{ include: typeof customerInclude }>): AdminCustomer => {
    const completed = u.orders.filter((o) => o.stage === 'completed');
    return {
      id: u.id, code: customerCode(u.number), name: u.fullName, phone: u.phone, email: u.email, wilaya: wilayaName(u.wilayaCode), address: u.address, status: u.status,
      orders: u.orders.length, completed: completed.length, spend: completed.reduce((sum, o) => sum + o.total, 0), disputes: u.disputesOpened.length,
      openDisputes: u.disputesOpened.filter((d) => d.status !== 'resolved').length, joinedAt: iso(u.createdAt),
      recent: u.orders.slice(0, 4).map((o) => ({ id: o.id, code: orderCode(o.number), item: o.item, stage: o.stage, bakeries: o.allocations.map((a) => a.business.name) })),
    };
  };
  app.get('/customers', {
    schema: { querystring: search.extend({ wilaya: z.coerce.number().int().min(1).max(58).optional(), status: z.enum(['active', 'flagged', 'suspended']).optional() }) },
  }, (req) => {
    const { q, wilaya, status } = req.query;
    const number = q && codeNumber(q);
    const where: Prisma.UserWhereInput = {
      role: 'customer', ...(wilaya && { wilayaCode: wilaya }), ...(status && { status }),
      ...(q && { OR: [{ fullName: contains(q) }, { email: contains(q) }, { phone: { contains: q.replace(/\s/g, '').replace(/^0/, '') } }, ...(number ? [{ number }] : [])] }),
    };
    return paginate(
      req.query,
      (page) => db.user.findMany({ where, include: customerInclude, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...page }),
      () => db.user.count({ where }), customerView,
    );
  });
  app.post('/customers/:id/action', { schema: { params: idParams, body: customerActionSchema } }, async (req) => {
    const { action, reason } = req.body;
    const user = await db.user.findFirst({ where: { id: req.params.id, role: 'customer' } });
    if (!user) throw notFound('This customer');
    if (action === 'suspend') keepShared(user);
    const next = { suspend: 'suspended', reinstate: 'active', flag: 'flagged', reset_password: user.status }[action] as typeof user.status;
    if (action !== 'reset_password' && next === user.status) throw conflict('INVALID_TRANSITION', `This customer is already ${next}.`);
    if (action === 'reset_password' && user.status === 'suspended') throw conflict('INVALID_TRANSITION', 'Reinstate this customer first.');
    const code = action === 'reset_password' ? await sendCode(req, user, 'password_reset') : null;
    await transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { status: next } });
      await audit(tx, req.user.id, {
        action: `customer.${action}`, targetType: 'customer', targetId: user.id, targetLabel: `${customerCode(user.number)} · ${user.fullName}`, reason,
        before: { status: user.status }, after: { status: next },
      });
    });
    if (action === 'suspend' || action === 'reset_password') await endAllSessions(user.id);
    const row = await db.user.findUniqueOrThrow({ where: { id: user.id }, include: customerInclude });
    return { customer: customerView(row), devCode: code?.devCode };
  });

  // Pastry categories
  const checkParent = async (parentId: string | null | undefined, id?: string) => {
    if (!parentId) return;
    const parent = await db.category.findUnique({ where: { id: parentId } });
    if (!parent || parent.parentId || parent.id === id) throw invalid('parentId', 'Choose a main category');
    if (id && (await db.category.count({ where: { parentId: id } }))) throw invalid('parentId', 'This category has sub-categories, so it must stay a main category');
  };
  const logCategory = (tx: Prisma.TransactionClient, adminId: string, action: string, category: { id: string; name: string }, before?: Prisma.InputJsonObject, after?: Prisma.InputJsonObject) =>
    audit(tx, adminId, { action: `category.${action}`, targetType: 'category', targetId: category.id, targetLabel: category.name, reason: `Category ${action}d in the taxonomy editor`, before, after });

  app.get('/categories', () => categoryTree(false));
  app.post('/categories', { schema: { body: categorySchema } }, async (req, reply) => {
    leadOnly(req);
    await checkParent(req.body.parentId);
    const base = slugify(req.body.name);
    const slug = (await db.category.count({ where: { slug: base } })) ? `${base}-${Date.now().toString(36)}` : base;
    await transaction(async (tx) => {
      const category = await tx.category.create({ data: { ...req.body, parentId: req.body.parentId ?? null, slug } });
      await logCategory(tx, req.user.id, 'create', category, undefined, req.body);
    });
    return reply.status(201).send(await categoryTree(false));
  });
  app.patch('/categories/:id', { schema: { params: idParams, body: categorySchema.partial() } }, async (req) => {
    leadOnly(req);
    const category = await db.category.findUnique({ where: { id: req.params.id } });
    if (!category) throw notFound('This category');
    await checkParent(req.body.parentId, category.id);
    const { name, sortOrder, minBatch, keywords, active } = category;
    await transaction(async (tx) => {
      await tx.category.update({ where: { id: category.id }, data: req.body });
      await logCategory(tx, req.user.id, 'update', category, { name, sortOrder, minBatch, keywords, active }, req.body);
    });
    return categoryTree(false);
  });
  app.delete('/categories/:id', { schema: { params: idParams } }, async (req) => {
    leadOnly(req);
    const category = await db.category.findUnique({ where: { id: req.params.id }, include: { _count: { select: { orders: true, children: true, businesses: true, posts: true } } } });
    if (!category) throw notFound('This category');
    if (Object.values(category._count).some(Boolean)) throw conflict('IN_USE', 'Bakeries, orders or sub-categories use this category. Deactivate it instead.');
    await transaction(async (tx) => {
      await tx.category.delete({ where: { id: category.id } });
      await logCategory(tx, req.user.id, 'delete', category);
    });
    return categoryTree(false);
  });

  // Orders and matching
  app.get('/orders', {
    schema: { querystring: search.extend({ stage: z.enum(keysOf(ORDER_STAGES)).optional(), alert: z.stringbool().optional() }) },
  }, (req) => {
    const { q, stage, alert } = req.query;
    const number = q && codeNumber(q);
    const where: Prisma.OrderWhereInput = {
      ...(stage && { stage }), ...(alert && { flag: 'capacity_alert', stage: { not: 'cancelled' } }),
      ...(q && { OR: [{ item: contains(q) }, { customer: { fullName: contains(q) } }, { allocations: { some: { business: { name: contains(q) } } } }, ...(number ? [{ number }] : [])] }),
    };
    return paginate(
      req.query,
      (page) => db.order.findMany({ where, include: orderInclude, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...page }),
      () => db.order.count({ where }), orderSummary,
    );
  });
  app.get('/orders/:id', { schema: { params: idParams } }, async (req) => {
    if (!(await db.order.count({ where: { id: req.params.id } }))) throw notFound('This order');
    return orderDetail(req.params.id);
  });
  app.post('/orders/:id/intervene', { schema: { params: idParams, body: interveneSchema } }, async (req) => {
    const { reallocations, reason } = req.body;
    await transaction(async (tx) => {
      const order = await lockOrder(tx, req.params.id);
      const names = async () => Object.fromEntries((await tx.allocation.findMany({
        where: { orderId: order.id, response: { in: ['pending', 'accepted'] } }, include: { business: true },
      })).map((a) => [a.business.name, a.quantity]));
      const before = await names();
      await reallocate(tx, order, reallocations);
      await notify(tx, order.customerId, {
        type: 'order', title: `Delica changed the bakeries for ${orderCode(order.number)}`, body: 'Your order and price stay the same.', link: `/orders/${order.id}`,
      });
      await audit(tx, req.user.id, {
        action: 'order.intervene', targetType: 'order', targetId: order.id, targetLabel: `${orderCode(order.number)} · ${order.item}`, reason, before, after: await names(),
      });
    });
    return orderDetail(req.params.id);
  });

  app.get('/matching', { schema: { querystring: search.extend({ alert: z.stringbool().optional() }) } }, (req) => {
    const number = req.query.q && codeNumber(req.query.q);
    const where: Prisma.MatchingRunWhereInput = {
      ...(req.query.alert && { outcome: 'conflict', order: { flag: 'capacity_alert', stage: { not: 'cancelled' } } }),
      ...(req.query.q && { order: { OR: [{ item: contains(req.query.q) }, ...(number ? [{ number }] : [])] } }),
    };
    return paginate(
      req.query,
      (page) => db.matchingRun.findMany({
        where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...page,
        include: { order: { include: { category: true } }, candidates: { include: candidateInclude, orderBy: [{ proposedQty: 'desc' }, { score: 'desc' }] } },
      }),
      () => db.matchingRun.count({ where }),
      (r): AdminMatchingRun => ({
        id: r.id, orderId: r.orderId, orderCode: orderCode(r.order.number), item: r.order.item, quantity: r.quantity, unit: r.order.unit, wilaya: wilayaName(r.order.wilayaCode),
        category: r.order.category.name, replacement: r.replacement, outcome: r.outcome, createdAt: iso(r.createdAt), weights: r.weights as Record<string, number>,
        needsAction: r.outcome === 'conflict' && r.order.flag === 'capacity_alert' && r.order.stage !== 'cancelled', candidates: r.candidates.map(candidateView),
      }),
    );
  });

  // Moderation. Only visibility can change: no endpoint edits a review's text or rating.
  app.get('/reports', { schema: { querystring: pageSchema.extend({ target: z.enum(['review', 'moment', 'portfolio_photo']).optional() }) } }, (req) => {
    const where: Prisma.ContentReportWhereInput = { status: 'queued', ...(req.query.target && { target: req.query.target }) };
    return paginate(
      req.query,
      (page) => db.contentReport.findMany({
        where, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], ...page,
        include: { reporter: true, review: { include: { ...reviewInclude, order: true } }, post: { include: { ...postInclude, business: { include: { owner: true } } } } },
      }),
      () => db.contentReport.count({ where }),
      (r): AdminReport => ({
        id: r.id, target: r.target, reason: r.reason, details: r.details, reporter: r.reporter.fullName, createdAt: iso(r.createdAt),
        review: r.review && reviewView(r.review), post: r.post && { ...postView(r.post), business: r.post.business.name },
        orderCode: r.review ? orderCode(r.review.order.number) : null, author: r.review?.customer.fullName ?? r.post?.business.owner.fullName ?? 'Unknown',
      }),
    );
  });
  app.post('/reports/:id/action', { schema: { params: idParams, body: reportActionSchema } }, async (req) => {
    const { action, reason } = req.body;
    const report = await db.contentReport.findUnique({ where: { id: req.params.id }, include: { review: true, post: { include: { business: true } } } });
    if (!report) throw notFound('This report');
    if (report.status !== 'queued') throw conflict('ALREADY_DECIDED', 'Another admin already handled this report.');
    const visibility = { dismiss: 'public', restrict: 'restricted', remove: 'removed' }[action] as 'public' | 'restricted' | 'removed';
    const status = { dismiss: 'dismissed', restrict: 'restricted', remove: 'removed' }[action] as 'dismissed' | 'restricted' | 'removed';
    await transaction(async (tx) => {
      const same = report.reviewId ? { reviewId: report.reviewId } : { postId: report.postId };
      await tx.contentReport.updateMany({ where: { ...same, status: 'queued' }, data: { status, resolvedAt: new Date() } });
      if (action !== 'dismiss') {
        if (report.review) {
          await tx.review.update({ where: { id: report.review.id }, data: { visibility } });
          await refreshReputation(tx, report.review.businessId);
        }
        if (report.post) await tx.portfolioPost.update({ where: { id: report.post.id }, data: { visibility } });
        const author = report.review?.customerId ?? report.post?.business.ownerId;
        if (author) await notify(tx, author, { type: 'moderation', title: `Your ${report.review ? 'review' : 'photo'} is ${action === 'remove' ? 'no longer shown' : 'hidden from public pages'}`, body: reason });
      }
      await audit(tx, req.user.id, {
        action: `content.${action}`, targetType: report.target, targetId: report.reviewId ?? report.postId ?? report.id,
        targetLabel: report.review ? `Review ${reviewCode(report.review.number)}` : `Photo “${report.post?.title ?? 'removed'}”`, reason, after: { visibility },
      });
    });
    return { ok: true };
  });

  // Disputes
  app.get('/disputes', { schema: { querystring: pageSchema.extend({ status: z.enum(keysOf(DISPUTE_STATUSES)).optional() }) } }, (req) => {
    const where: Prisma.DisputeWhereInput = req.query.status ? { status: req.query.status } : {};
    return paginate(
      req.query,
      (page) => db.dispute.findMany({ where, include: disputeInclude, orderBy: [{ decidedAt: { sort: 'desc', nulls: 'first' } }, { slaDueAt: 'asc' }, { id: 'asc' }], ...page }),
      () => db.dispute.count({ where }), disputeSummary,
    );
  });
  const openDispute = async (id: string) => {
    const row = await db.dispute.findUnique({ where: { id }, include: { ...disputeInclude, allocation: { include: { business: true } } } });
    if (!row) throw notFound('This case');
    return row;
  };
  app.get('/disputes/:id', { schema: { params: idParams } }, async (req) => {
    await openDispute(req.params.id);
    return disputeDetail(req.params.id, req.user.id);
  });
  app.post('/disputes/:id/messages', { schema: { params: idParams, body: messageSchema } }, async (req) => {
    const row = await openDispute(req.params.id);
    if (row.status === 'resolved') throw conflict('INVALID_TRANSITION', 'This case is closed.');
    await transaction(async (tx) => {
      await tx.disputeMessage.create({ data: { disputeId: row.id, senderId: req.user.id, body: req.body.body } });
      if (row.status === 'open') await tx.dispute.update({ where: { id: row.id }, data: { status: 'under_review' } });
      const message = { type: 'dispute', title: `Delica replied: ${row.title}`, body: req.body.body.slice(0, 140) };
      await notify(tx, row.openedById, { ...message, link: `/account/disputes/${row.id}` });
      await notify(tx, row.allocation.business.ownerId, { ...message, link: `/disputes/${row.id}` });
    });
    return disputeDetail(row.id, req.user.id);
  });
  app.post('/disputes/:id/decision', { schema: { params: idParams, body: decisionSchema } }, async (req) => {
    const { outcome, refundAmount, reason } = req.body;
    const row = await openDispute(req.params.id);
    const refund = outcome === 'full_refund' ? row.allocation.amount : outcome === 'partial_refund' ? refundAmount : 0;
    if (refund > row.allocation.amount) throw invalid('refundAmount', `The bakery's share was ${formatDzd(row.allocation.amount)}`);
    await transaction(async (tx) => {
      const decided = await tx.dispute.updateMany({
        where: { id: row.id, status: { not: 'resolved' } },
        data: { status: 'resolved', outcome, refundAmount: refund || null, decisionReason: reason, decidedById: req.user.id, decidedAt: new Date() },
      });
      if (!decided.count) throw conflict('ALREADY_DECIDED', 'This case was already decided.');
      const message = { type: 'dispute', title: `Decision: ${DISPUTE_OUTCOMES[outcome]}`, body: refund ? `${formatDzd(refund)}. ${reason}` : reason };
      await notify(tx, row.openedById, { ...message, link: `/account/disputes/${row.id}` });
      await notify(tx, row.allocation.business.ownerId, { ...message, link: `/disputes/${row.id}` });
      await audit(tx, req.user.id, {
        action: 'dispute.decide', targetType: 'dispute', targetId: row.id, targetLabel: `${disputeCode(row.number)} · ${row.title}`, reason,
        before: { status: row.status }, after: { status: 'resolved', outcome, refundAmount: refund },
      });
    });
    return disputeDetail(row.id, req.user.id);
  });

  // Announcements
  const announcementView = async (rows: Prisma.AnnouncementGetPayload<object>[]): Promise<AnnouncementView[]> => {
    const where = { announcementId: { in: rows.map((r) => r.id) } };
    const [sent, read] = await Promise.all([
      db.notification.groupBy({ by: ['announcementId'], where, _count: true }), db.notification.groupBy({ by: ['announcementId'], where: { ...where, readAt: { not: null } }, _count: true }),
    ]);
    return rows.map((r) => {
      const recipients = sent.find((s) => s.announcementId === r.id)?._count ?? 0;
      const opened = read.find((s) => s.announcementId === r.id)?._count ?? 0;
      return {
        id: r.id, audience: r.audience, headline: r.headline, body: r.body, status: r.status, sentAt: r.sentAt && iso(r.sentAt), recipients,
        readRate: recipients ? Math.round((opened / recipients) * 100) : null, createdAt: iso(r.createdAt),
      };
    });
  };
  const saveAnnouncement = async (req: { user: { id: string; role: string } }, body: z.infer<typeof announcementSchema>, id?: string) => {
    if (body.audience === 'all_users') leadOnly(req);
    const { send, ...fields } = body;
    const row = await transaction(async (tx) => {
      const draft = id ? await tx.announcement.update({ where: { id }, data: fields }) : await tx.announcement.create({ data: { ...fields, authorId: req.user.id } });
      if (!send) return draft;
      const roles = { all_owners: ['owner'], all_customers: ['customer'], all_users: ['owner', 'customer'] }[fields.audience];
      await tx.$executeRaw`
        INSERT INTO notifications (id, user_id, announcement_id, type, title, body)
        SELECT gen_random_uuid(), id, ${draft.id}::uuid, 'announcement', ${fields.headline}, ${fields.body} FROM users
        WHERE role::text = ANY(${roles}) AND status <> 'suspended' AND COALESCE(settings->>'announcements', 'true') <> 'false'`;
      await audit(tx, req.user.id, {
        action: 'announcement.send', targetType: 'announcement', targetId: draft.id, targetLabel: fields.headline, reason: `Sent to ${AUDIENCES[fields.audience].toLowerCase()}`,
      });
      return tx.announcement.update({ where: { id: draft.id }, data: { status: 'sent', sentAt: new Date() } });
    });
    return (await announcementView([row]))[0]!;
  };
  const draftOnly = async (id: string) => {
    const row = await db.announcement.findUnique({ where: { id } });
    if (!row) throw notFound('This announcement');
    if (row.status !== 'draft') throw conflict('INVALID_TRANSITION', 'This announcement was already sent.');
  };
  app.get('/announcements', { schema: { querystring: pageSchema } }, async (req) => {
    const page = await paginate(
      req.query, (args) => db.announcement.findMany({ orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...args }), () => db.announcement.count(), (row) => row,
    );
    return { ...page, data: await announcementView(page.data) };
  });
  app.post('/announcements', { schema: { body: announcementSchema } }, async (req, reply) => reply.status(201).send(await saveAnnouncement(req, req.body)));
  app.put('/announcements/:id', { schema: { params: idParams, body: announcementSchema } }, async (req) => {
    await draftOnly(req.params.id);
    return saveAnnouncement(req, req.body, req.params.id);
  });
  app.delete('/announcements/:id', { schema: { params: idParams } }, async (req) => {
    await draftOnly(req.params.id);
    await db.announcement.delete({ where: { id: req.params.id } });
    return { ok: true };
  });

  // Analytics: the last 30 days compared with the 30 days before
  app.get('/analytics', async (): Promise<Analytics> => {
    const placed = { stage: { not: 'cancelled' } } satisfies Prisma.OrderWhereInput;
    const [now, before, split, customers, wilayas, categories] = await Promise.all([
      db.order.aggregate({ where: { ...placed, createdAt: { gte: daysAgo(30) } }, _sum: { total: true } }),
      db.order.aggregate({ where: { ...placed, createdAt: { gte: daysAgo(60), lt: daysAgo(30) } }, _sum: { total: true } }),
      db.$queryRaw<{ size: number | null; bakeries: number | null }[]>`
        SELECT AVG(quantity)::float AS size, AVG(bakeries)::float AS bakeries FROM (
          SELECT o.id, o.quantity, COUNT(a.id) AS bakeries FROM orders o JOIN allocations a ON a.order_id = o.id AND a.response IN ('pending', 'accepted')
          WHERE o.stage <> 'cancelled' GROUP BY o.id HAVING COUNT(a.id) > 1) t`,
      db.order.groupBy({ by: ['customerId'], where: placed, _count: true }),
      db.order.groupBy({ by: ['wilayaCode'], where: placed, _count: true, orderBy: { _count: { id: 'desc' } } }),
      db.$queryRaw<{ name: string; orders: number }[]>`
        SELECT COALESCE(p.name, c.name) AS name, COUNT(*)::int AS orders FROM orders o JOIN categories c ON c.id = o.category_id LEFT JOIN categories p ON p.id = c.parent_id
        WHERE o.stage <> 'cancelled' GROUP BY 1 ORDER BY 2 DESC`,
    ]);
    const gmv = now._sum.total ?? 0;
    const total = wilayas.reduce((sum, w) => sum + w._count, 0);
    const share = (part: number) => (total ? Math.round((part / total) * 100) : 0);
    return {
      gmv, gmvChange: percentChange(gmv, before._sum.total ?? 0),
      splitSize: split[0]?.size ? Math.round(split[0].size) : null, splitBakeries: split[0]?.bakeries ? Math.round(split[0].bakeries * 10) / 10 : null,
      repeatRate: customers.length ? Math.round((customers.filter((c) => c._count > 1).length / customers.length) * 100) : null,
      wilayas: wilayas.slice(0, 6).map((w) => ({ name: wilayaName(w.wilayaCode), code: w.wilayaCode, orders: w._count, share: share(w._count) })),
      categories: categories.map((c) => ({ name: c.name, share: share(c.orders) })),
    };
  });

  // Audit history
  app.get('/audit', {
    schema: {
      querystring: pageSchema.extend({
        type: z.enum(['business', 'customer', 'category', 'order', 'content', 'dispute', 'announcement']).optional(), adminId: z.uuid().optional(),
        from: z.iso.date().optional(), to: z.iso.date().optional(),
      }),
    },
  }, (req) => {
    const { type, adminId, from, to } = req.query;
    const where: Prisma.AuditLogWhereInput = {
      ...(type && { action: { startsWith: `${type}.` } }), ...(adminId && { actorId: adminId }),
      createdAt: { ...(from && { gte: new Date(`${from}T00:00:00+01:00`) }), ...(to && { lte: new Date(`${to}T23:59:59.999+01:00`) }) },
    };
    return paginate(
      req.query,
      (page) => db.auditLog.findMany({ where, include: { actor: true }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...page }),
      () => db.auditLog.count({ where }),
      (a): AuditView => ({
        id: a.id, action: a.action, target: a.targetLabel, targetType: a.targetType, admin: a.actor?.fullName ?? 'System', reason: a.reason, createdAt: iso(a.createdAt),
      }),
    );
  });
  app.get('/admins', () => db.user.findMany({ where: { role: { in: ['admin', 'lead_admin'] } }, select: { id: true, fullName: true }, orderBy: { fullName: 'asc' } }));
};
