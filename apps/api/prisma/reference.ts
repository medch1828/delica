import { WILAYAS } from '@delica/shared';
import type { PrismaClient } from '../src/generated/prisma/client';

interface CategorySeed { slug: string; name: string; description?: string; imageUrl?: string; minBatch: number; keywords: string[]; children?: CategorySeed[] }
const CATEGORIES: CategorySeed[] = [
  {
    slug: 'cakes', name: 'Cakes', description: 'Birthday, wedding and tiered cakes', imageUrl: '/seed/celebration-cake.jpg', minBatch: 1, keywords: ['cake', 'gateau', 'gâteau', 'tarte'],
    children: [
      { slug: 'birthday-cakes', name: 'Birthday Cakes', minBatch: 1, keywords: ['birthday', 'anniversaire', 'number cake', 'kids cake'] },
      { slug: 'wedding-cakes', name: 'Wedding & Engagement Tier Cakes', minBatch: 1, keywords: ['wedding cake', 'engagement cake', 'tiered', 'piece montee', 'mariage'] },
    ],
  },
  {
    slug: 'traditional-sweets', name: 'Traditional Algerian Sweets', description: 'Baklawa, makrout, dziriates and tamina', imageUrl: '/seed/baklawa-tray.jpg', minBatch: 50,
    keywords: ['traditional', 'traditionnel', 'tamina', 'griwech', 'halwa', 'tcharek', 'halawiyat'],
    children: [
      { slug: 'baklawa', name: 'Baklawa', minBatch: 50, keywords: ['baklawa', 'baklava', 'baqlawa'] },
      { slug: 'makrout', name: 'Makrout (El Louz & Tmar)', minBatch: 50, keywords: ['makrout', 'makroud', 'el louz', 'tmar'] },
      { slug: 'dziriates', name: 'Dziriates & Mchewek', minBatch: 50, keywords: ['dziriate', 'dziriettes', 'mchewek', 'arayeche', 'mkhabez'] },
    ],
  },
  {
    slug: 'modern-pastries', name: 'Modern Pastries & Desserts', description: 'Cupcakes, macarons, tartelettes', imageUrl: '/seed/modern-pastries.jpg', minBatch: 50,
    keywords: ['pastries', 'dessert', 'mignardise', 'petit four', 'verrine', 'cheesecake'],
    children: [
      { slug: 'cupcakes', name: 'Cupcakes & Muffins', minBatch: 50, keywords: ['cupcake', 'muffin'] },
      { slug: 'macarons', name: 'Macarons & Tartelettes', minBatch: 50, keywords: ['macaron', 'tartelette', 'eclair'] },
    ],
  },
  {
    slug: 'bakery', name: 'Bakery & Sweet Products', description: 'Croissants, brioche and sweet breads', imageUrl: '/seed/almond-croissants.jpg', minBatch: 30, keywords: ['bread', 'pain', 'bakery', 'mouna'],
    children: [{ slug: 'viennoiseries', name: 'Viennoiseries & Brioche', minBatch: 30, keywords: ['croissant', 'brioche', 'viennoiserie', 'pain au chocolat'] }],
  },
  {
    slug: 'dessert-boxes', name: 'Dessert Boxes & Special Orders', description: 'Gift boxes for Eid, weddings and offices', imageUrl: '/seed/dessert-box.jpg', minBatch: 20, keywords: ['box', 'coffret', 'boite', 'gift'],
    children: [{ slug: 'gift-assortments', name: 'Eid & Wedding Gift Assortments', minBatch: 20, keywords: ['eid', 'aid box', 'gift box', 'assortment', 'assortiment'] }],
  },
];

/** Wilayas and pastry categories: needed in every environment. Never overwrites changes made by an admin. */
export async function seedReference(db: PrismaClient) {
  await db.wilaya.createMany({ data: WILAYAS, skipDuplicates: true });
  if (await db.category.count()) return;
  for (const [index, { children = [], ...root }] of CATEGORIES.entries()) {
    const parent = await db.category.create({ data: { ...root, sortOrder: (index + 1) * 10 } });
    await db.category.createMany({ data: children.map((child, i) => ({ slug: child.slug, name: child.name, minBatch: child.minBatch, keywords: child.keywords, parentId: parent.id, sortOrder: (i + 1) * 10 })) });
  }
}
