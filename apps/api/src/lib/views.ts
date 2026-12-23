import {
  DEFAULT_SETTINGS, customerCode, disputeCode, isActive, orderCode, orderProgress, reviewCode, shortName, wilayaName,
  type AllocationView, type BusinessCard, type CandidateView, type CategoryView, type DisputeDetail, type DisputeSummary, type Me,
  type OrderDetail, type OrderSummary, type PostView, type ProductView, type ReviewView, type SampleView, type Settings,
} from '@delica/shared';
import { db, type Prisma } from '../db';
import type { Product, Sample } from '../generated/prisma/client';
import type { AuthUser } from './auth';

const iso = (date: Date) => date.toISOString();

export async function meView(user: AuthUser): Promise<Me> {
  const { business } = user;
  return {
    id: user.id, code: customerCode(user.number), role: user.role, status: user.status, fullName: user.fullName, email: user.email, phone: user.phone,
    wilayaCode: user.wilayaCode, address: user.address, settings: { ...DEFAULT_SETTINGS, ...(user.settings as Partial<Settings>) },
    unread: await db.notification.count({ where: { userId: user.id, readAt: null } }), createdAt: iso(user.createdAt),
    business: business && {
      id: business.id, slug: business.slug, name: business.name, status: business.status, statusReason: business.statusReason,
      onboardingStep: business.onboardingStep, avatarUrl: business.avatarUrl, level: business.level, ratingAvg: business.ratingAvg,
      area: business.area, wilaya: wilayaName(business.wilayaCode),
    },
  };
}

export const cardInclude = {
  categories: { include: { category: true } },
  posts: { where: { visibility: 'public', mediaType: 'photo' }, orderBy: { createdAt: 'desc' }, take: 3 },
} satisfies Prisma.BusinessInclude;
type BusinessRow = Prisma.BusinessGetPayload<{ include: typeof cardInclude }>;
export const cardView = (b: BusinessRow): BusinessCard => ({
  id: b.id, slug: b.slug, name: b.name, area: b.area, wilaya: wilayaName(b.wilayaCode), level: b.level, availability: b.availability,
  ratingAvg: b.ratingAvg, ratingCount: b.ratingCount, avatarUrl: b.avatarUrl, coverUrl: b.coverUrl,
  specialties: b.categories.map((c) => c.category).sort((x, y) => x.sortOrder - y.sortOrder).map((c) => c.name), photos: b.posts.map((p) => p.mediaUrl),
});

export const productView = (p: Product): ProductView => ({
  id: p.id, name: p.name, description: p.description, price: p.price, unit: p.unit, minQuantity: p.minQuantity, imageUrl: p.imageUrl,
});
export const postInclude = { category: true } satisfies Prisma.PortfolioPostInclude;
export const postView = (p: Prisma.PortfolioPostGetPayload<{ include: typeof postInclude }>): PostView => ({
  id: p.id, title: p.title, mediaUrl: p.mediaUrl, mediaType: p.mediaType, category: p.category?.name ?? null, createdAt: iso(p.createdAt),
});

export const reviewInclude = { customer: true, business: true } satisfies Prisma.ReviewInclude;
type ReviewRow = Prisma.ReviewGetPayload<{ include: typeof reviewInclude }>;
export const reviewView = (r: ReviewRow, viewerId?: string): ReviewView => ({
  id: r.id, code: reviewCode(r.number), rating: r.rating, body: r.body, occasion: r.occasion, photos: r.photos, createdAt: iso(r.createdAt),
  customer: shortName(r.customer.fullName), reply: r.reply, business: { name: r.business.name, slug: r.business.slug },
  orderId: viewerId === r.customerId ? r.orderId : null, visibility: r.visibility,
});

export async function categoryTree(onlyActive: boolean): Promise<CategoryView[]> {
  const rows = await db.category.findMany({
    where: onlyActive ? { active: true } : {}, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    include: { businesses: { where: { business: { status: 'approved' } }, select: { businessId: true } } },
  });
  return rows.filter((row) => !row.parentId).map((root) => {
    const children = rows.filter((row) => row.parentId === root.id);
    const view = (row: (typeof rows)[number], ids: string[], nested: CategoryView[]): CategoryView => ({
      id: row.id, parentId: row.parentId, slug: row.slug, name: row.name, description: row.description, imageUrl: row.imageUrl, sortOrder: row.sortOrder,
      minBatch: row.minBatch, keywords: row.keywords, active: row.active, businesses: new Set(ids).size, children: nested,
    });
    const idsOf = (row: (typeof rows)[number]) => row.businesses.map((b) => b.businessId);
    return view(root, [root, ...children].flatMap(idsOf), children.map((child) => view(child, idsOf(child), [])));
  });
}

export const sampleView = (s: Sample): SampleView => ({
  id: s.id, revision: s.revision, title: s.title, mediaUrl: s.mediaUrl, mediaType: s.mediaType, caption: s.caption, status: s.status,
  customerNote: s.customerNote, reviewedAt: s.reviewedAt && iso(s.reviewedAt), createdAt: iso(s.createdAt),
});

const allocationInclude = {
  business: true, review: { select: { id: true } }, replacedBy: { select: { id: true } },
  samples: { orderBy: { revision: 'desc' } }, updates: { orderBy: { createdAt: 'desc' }, take: 1 },
} satisfies Prisma.AllocationInclude;
export const orderInclude = {
  customer: true, category: true, allocations: { include: allocationInclude, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
} satisfies Prisma.OrderInclude;
type OrderRow = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

const allocationView = (a: OrderRow['allocations'][number]): AllocationView => ({
  id: a.id, quantity: a.quantity, amount: a.amount, reason: a.reason, response: a.response, declineReason: a.declineReason, respondBy: iso(a.respondBy),
  productionStatus: a.productionStatus, deadlineAt: iso(a.deadlineAt), updatedAt: iso(a.updates[0]?.createdAt ?? a.updatedAt), note: a.updates[0]?.note ?? '',
  version: a.version, replacedBy: a.replacedBy?.id ?? null,
  business: {
    id: a.business.id, slug: a.business.slug, name: a.business.name, avatarUrl: a.business.avatarUrl, wilaya: wilayaName(a.business.wilayaCode),
    ratingAvg: a.business.ratingAvg, ratingCount: a.business.ratingCount,
  },
  samples: a.samples.map(sampleView), reviewId: a.review?.id ?? null,
});

export function orderSummary(o: OrderRow): OrderSummary {
  const active = o.allocations.filter(isActive);
  return {
    id: o.id, code: orderCode(o.number), item: o.item, quantity: o.quantity, unit: o.unit, stage: o.stage, flag: o.flag, total: o.total,
    deadlineAt: iso(o.deadlineAt), createdAt: iso(o.createdAt), fulfilment: o.fulfilment, wilaya: wilayaName(o.wilayaCode), progress: orderProgress(o.allocations),
    bakeries: active.map((a) => a.business.name), customer: o.customer.fullName,
    samplesPending: o.stage === 'cancelled' ? 0 : active.filter((a) => a.samples[0]?.status === 'awaiting_review').length,
    reviewsDue: active.filter((a) => a.productionStatus === 'delivered' && !a.review).length,
  };
}

export const candidateInclude = { business: true } satisfies Prisma.MatchingCandidateInclude;
export const candidateView = (c: Prisma.MatchingCandidateGetPayload<{ include: typeof candidateInclude }>): CandidateView => ({
  id: c.id, businessId: c.businessId, name: c.business.name, slug: c.business.slug, wilaya: wilayaName(c.business.wilayaCode), level: c.business.level,
  ratingAvg: c.business.ratingAvg, capacity: c.capacity, available: c.available, score: c.score, proposedQty: c.proposedQty, validation: c.validation, reason: c.reason,
});

export const disputeInclude = {
  order: true, openedBy: true, allocation: { include: { business: true } },
} satisfies Prisma.DisputeInclude;
type DisputeRow = Prisma.DisputeGetPayload<{ include: typeof disputeInclude }>;
export const disputeSummary = (d: DisputeRow): DisputeSummary => ({
  id: d.id, code: disputeCode(d.number), title: d.title, status: d.status, orderId: d.orderId, orderCode: orderCode(d.order.number), customer: d.openedBy.fullName,
  business: d.allocation.business.name, wilaya: wilayaName(d.order.wilayaCode), claimedAmount: d.claimedAmount, slaDueAt: iso(d.slaDueAt), createdAt: iso(d.createdAt),
  outcome: d.outcome, refundAmount: d.refundAmount,
});
export async function disputeDetail(id: string, viewerId: string): Promise<DisputeDetail> {
  const row = await db.dispute.findUniqueOrThrow({
    where: { id }, include: { ...disputeInclude, messages: { include: { sender: true }, orderBy: { createdAt: 'asc' } } },
  });
  return {
    ...disputeSummary(row), decisionReason: row.decisionReason, allocationAmount: row.allocation.amount,
    messages: row.messages.map((m) => ({
      id: m.id, body: m.body, createdAt: iso(m.createdAt), mine: m.senderId === viewerId, sender: m.sender.fullName,
      role: m.sender.role === 'lead_admin' ? 'admin' : m.sender.role,
    })),
  };
}

export async function orderDetail(id: string): Promise<OrderDetail> {
  const order = await db.order.findUniqueOrThrow({
    where: { id },
    include: {
      ...orderInclude, attachments: true, disputes: { include: disputeInclude, orderBy: { createdAt: 'desc' } },
      runs: { orderBy: { createdAt: 'desc' }, take: 1, include: { candidates: { include: candidateInclude, orderBy: { score: 'desc' } } } },
    },
  });
  const assigned = new Set(order.allocations.map((a) => a.businessId));
  return {
    ...orderSummary(order), category: order.category.name, guests: order.guests, sizeWeight: order.sizeWeight, flavors: order.flavors, fillings: order.fillings,
    colors: order.colors, decorations: order.decorations, requirements: order.requirements, budgetMin: order.budgetMin, budgetMax: order.budgetMax,
    address: order.address, instructions: order.instructions, cancelReason: order.cancelReason,
    attachments: order.attachments.map(({ id: attachmentId, url, name, type }) => ({ id: attachmentId, url, name, type })),
    allocations: order.allocations.map(allocationView),
    missing: Math.max(0, order.quantity - order.allocations.filter(isActive).reduce((sum, a) => sum + a.quantity, 0)),
    backups: (order.runs[0]?.candidates ?? []).filter((c) => c.validation === 'considered' && !assigned.has(c.businessId)).map(candidateView),
    disputes: order.disputes.map(disputeSummary),
  };
}
