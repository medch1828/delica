import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { WILAYAS, businessQuerySchema, distanceKm, type BusinessProfile, type HomeData, type Level } from '@delica/shared';
import { db, type Prisma } from '../db';
import { notFound } from '../lib/errors';
import { paginate } from '../lib/http';
import { cardInclude, cardView, categoryTree, postInclude, postView, productView, reviewInclude, reviewView } from '../lib/views';

const best: Prisma.BusinessOrderByWithRelationInput[] = [{ level: 'desc' }, { ratingAvg: 'desc' }, { ratingCount: 'desc' }, { id: 'asc' }];
const SORTS: Record<string, Prisma.BusinessOrderByWithRelationInput[]> = {
  relevance: best,
  rating: [{ ratingAvg: 'desc' }, { ratingCount: 'desc' }, { id: 'asc' }],
  reviews: [{ ratingCount: 'desc' }, { id: 'asc' }],
  newest: [{ createdAt: 'desc' }, { id: 'asc' }],
};
const SMALL_WORDS = new Set(['and', 'for', 'the', 'with', 'custom', 'best', 'near', 'from', 'les', 'des', 'pour', 'avec']);

/** A bakery matches when any meaningful word appears in its name, place, specialities or products. */
function searchFilter(q: string): Prisma.BusinessWhereInput {
  const words = q.toLowerCase().split(/[^\p{L}\d]+/u).filter((w) => w.length > 2 && !SMALL_WORDS.has(w) && !/^\d+$/.test(w)).map((w) => w.replace(/s$/, ''));
  if (!words.length) return {};
  return {
    OR: words.flatMap((word): Prisma.BusinessWhereInput[] => {
      const has = { contains: word, mode: 'insensitive' } as const;
      return [
        { name: has }, { area: has }, { about: has }, { wilaya: { name: has } }, { categories: { some: { category: { name: has } } } },
        { categories: { some: { category: { keywords: { has: word } } } } }, { products: { some: { name: has } } },
      ];
    }),
  };
}

export const publicRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get('/categories', () => categoryTree(true));

  app.get('/home', { schema: { querystring: z.object({ wilaya: z.coerce.number().int().min(1).max(58).default(16) }) } }, async (req): Promise<HomeData> => {
    const here = WILAYAS[req.query.wilaya - 1]!;
    const approved = { status: 'approved' } as const;
    const [categories, featured, nearby, products, wilayas] = await Promise.all([
      categoryTree(true),
      db.business.findMany({ where: approved, include: cardInclude, orderBy: best, take: 3 }),
      db.business.findMany({ where: { ...approved, availability: { not: 'paused' } }, include: cardInclude, orderBy: best, take: 40 }),
      db.product.findMany({
        where: { business: approved, imageUrl: { not: null } }, include: { business: true }, distinct: ['businessId'],
        orderBy: [{ business: { completedOrders: 'desc' } }, { price: 'asc' }], take: 2,
      }),
      db.business.groupBy({ by: ['wilayaCode'], where: approved }),
    ]);
    const near = (b: { wilayaCode: number }) => distanceKm(here, WILAYAS[b.wilayaCode - 1]!);
    return {
      categories, featured: featured.map(cardView), wilayas: wilayas.length,
      recommended: nearby.sort((a, b) => near(a) - near(b)).slice(0, 3).map(cardView),
      products: products.map((p) => ({ ...productView(p), business: { slug: p.business.slug, name: p.business.name } })),
    };
  });

  app.get('/businesses', { schema: { querystring: businessQuerySchema } }, async (req) => {
    const { q, category, wilaya, minRating, level, available, maxPrice, sort } = req.query;
    const where: Prisma.BusinessWhereInput = {
      status: 'approved',
      AND: [
        q ? searchFilter(q) : {},
        category?.length ? { categories: { some: { category: { OR: [{ slug: { in: category } }, { parent: { slug: { in: category } } }] } } } } : {},
        wilaya ? { OR: [{ wilayaCode: wilaya }, { deliveryWilayas: { has: wilaya } }] } : {},
        minRating ? { ratingAvg: { gte: minRating } } : {},
        level?.length ? { level: { in: level.filter((l): l is Level => ['emerging', 'trusted', 'premium'].includes(l)) } } : {},
        available ? { availability: { not: 'paused' } } : {},
        maxPrice ? { products: { some: { price: { lte: maxPrice }, unit: 'kg' } } } : {},
      ],
    };
    return paginate(
      req.query,
      (page) => db.business.findMany({ where, include: cardInclude, orderBy: SORTS[sort], ...page }),
      () => db.business.count({ where }),
      cardView,
    );
  });

  app.get('/businesses/:slug', { schema: { params: z.object({ slug: z.string().max(120) }) } }, async (req): Promise<BusinessProfile> => {
    const business = await db.business.findFirst({
      where: { slug: req.params.slug, status: 'approved' },
      include: {
        categories: { include: { category: true } }, products: { orderBy: { createdAt: 'asc' } },
        posts: { where: { visibility: 'public' }, orderBy: { createdAt: 'desc' }, take: 24, include: postInclude },
        reviews: { where: { visibility: 'public' }, orderBy: [{ createdAt: 'desc' }], take: 12, include: reviewInclude },
      },
    });
    if (!business) throw notFound('This bakery');
    return {
      ...cardView(business), about: business.about, weeklyCapacity: business.weeklyCapacity, minOrder: business.minOrder, leadDaysMin: business.leadDaysMin,
      leadDaysMax: business.leadDaysMax, deliveryInfo: business.deliveryInfo, products: business.products.map(productView),
      portfolio: business.posts.map(postView), moments: business.reviews.map((r) => reviewView(r)),
    };
  });
};
