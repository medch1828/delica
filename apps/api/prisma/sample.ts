import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { MATCH_WEIGHTS, slugify, splitAmount, type Level, type OfferResponse, type OrderStage, type ProductionStatus, type SampleStatus } from '@delica/shared';
import type { Prisma, PrismaClient } from '../src/generated/prisma/client';
import { hashPassword } from '../src/lib/auth';
import { refreshReputation } from '../src/lib/orders';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const now = Date.now();
const at = (days: number, hour?: number) => {
  const date = new Date(now + days * DAY);
  if (hour !== undefined) date.setUTCHours(hour - 1, 0, 0, 0);
  return date;
};
/** The same numbers every time, so the sample data does not change between runs. */
let state = 20261220;
const random = () => {
  state = (state * 1664525 + 1013904223) % 4294967296;
  return state / 4294967296;
};
const between = (min: number, max: number) => Math.floor(min + random() * (max - min + 1));
const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]!;
const phone = (n: number) => `+213550${String(n).padStart(6, '0')}`;

interface BakerySeed {
  number: number; name: string; owner: string; wilaya: number; area: string; level: Level; rating: number; reviews: number; onTime: number;
  capacity: number; minOrder: number; lead: [number, number]; categories: string[]; about: string; avatar?: string; cover: string;
  delivery: number[]; deliveryInfo: string; status?: 'pending' | 'suspended'; registration: string; price: number;
  products: [name: string, description: string, price: number, unit: 'from' | 'kg' | 'piece', image: string][];
  portfolio: [title: string, image: string, category: string][];
}
const BAKERIES: BakerySeed[] = [
  {
    number: 2101, name: 'Atelier Yasmina', owner: 'Yasmina Haddad', wilaya: 16, area: 'Hydra', level: 'premium', rating: 4.9, reviews: 142, onTime: 0.97, capacity: 600, minOrder: 30, lead: [3, 7],
    categories: ['wedding-cakes', 'birthday-cakes', 'baklawa', 'cupcakes'], avatar: 'avatar-yasmina', cover: 'celebration-table', delivery: [16, 9, 35, 42], deliveryInfo: 'Delivery in Algiers, Blida, Boumerdès and Tipaza. Free pickup in Hydra.',
    about: 'Family pastry atelier in Hydra since 2011. We combine Algerois classics with modern celebration cakes, always made with real butter and Algerian almonds.', registration: 'RC-16/00-214563A', price: 260,
    products: [
      ['Custom Tiered Celebration Cake', 'Two to five tiers, flavours and decoration made to your design', 14500, 'from', 'celebration-cake'],
      ['Royal Baklawa Tray', 'Almond baklawa with orange blossom honey', 4600, 'kg', 'baklawa-pistachio'],
      ['Ivory & Gold Cupcakes', 'Vanilla sponge with silky buttercream', 280, 'piece', 'ivory-cupcakes'],
    ],
    portfolio: [['Engagement cake with sugar roses', 'engagement-cake', 'wedding-cakes'], ['Three-tier celebration cake', 'celebration-cake', 'wedding-cakes'], ['Ivory cupcakes for a henna night', 'ivory-cupcakes', 'cupcakes'], ['Celebration table in Hydra', 'celebration-table', 'wedding-cakes']],
  },
  {
    number: 2102, name: 'Pâtisserie El Bahdja', owner: 'Karim Belkacem', wilaya: 31, area: 'Sidi El Houari', level: 'trusted', rating: 4.8, reviews: 98, onTime: 0.93, capacity: 450, minOrder: 50, lead: [2, 6],
    categories: ['cupcakes', 'macarons', 'birthday-cakes', 'baklawa'], avatar: 'avatar-bahdja', cover: 'modern-pastries', delivery: [31, 16, 46, 27], deliveryInfo: 'Delivery in Oran and by refrigerated courier to Algiers.',
    about: 'Modern pastry with an Oran accent. Event cupcakes, macarons and dessert tables for parties of 30 to 600 guests.', registration: 'RC-31/00-338120B', price: 270,
    products: [
      ['Event Cupcake Assortment', 'Three flavours, toppings in your colours', 280, 'piece', 'pistachio-cupcakes'],
      ['Macaron Tower', 'Pistachio, rose and salted caramel', 3900, 'kg', 'modern-pastries'],
      ['Chocolate Birthday Cake', 'Dark chocolate, serves 12 or more', 6800, 'from', 'chocolate-cupcakes'],
    ],
    portfolio: [['Pistachio cupcakes', 'pistachio-cupcakes', 'cupcakes'], ['Chocolate cupcakes for a launch', 'chocolate-cupcakes', 'cupcakes'], ['Dessert table selection', 'modern-pastries', 'macarons']],
  },
  {
    number: 2103, name: 'Maison Zellige & Sucre', owner: 'Lina Bouzid', wilaya: 25, area: 'Centre', level: 'trusted', rating: 4.7, reviews: 64, onTime: 0.91, capacity: 380, minOrder: 40, lead: [3, 8],
    categories: ['baklawa', 'makrout', 'dziriates', 'gift-assortments', 'cupcakes'], cover: 'baklawa-tray', delivery: [25, 16, 19, 43], deliveryInfo: 'Delivery in Constantine, Sétif and Mila. Courier to Algiers on Thursdays.',
    about: 'Constantine sweets shaped by hand. Our djouzia and dziriates follow recipes passed down three generations.', registration: 'RC-25/00-120945B', price: 240,
    products: [
      ['Royal Baklawa & Makrout Tray', 'Mixed tray, 45 pieces a kilo', 4200, 'kg', 'baklawa-tray'],
      ['Dziriates', 'Almond tartlets with lemon and honey', 190, 'piece', 'sable-box'],
    ],
    portfolio: [['Mixed baklawa tray', 'baklawa-tray', 'baklawa'], ['Wedding gift boxes', 'dessert-box', 'gift-assortments'], ['Almond makrout', 'almond-makrout', 'makrout']],
  },
  {
    number: 2104, name: 'Koujina Douce', owner: 'Nesrine Ghali', wilaya: 13, area: 'Centre', level: 'emerging', rating: 4.6, reviews: 31, onTime: 0.87, capacity: 160, minOrder: 20, lead: [2, 5],
    categories: ['viennoiseries', 'traditional-sweets', 'cupcakes', 'baklawa'], avatar: 'avatar-koujina', cover: 'almond-croissants', delivery: [13, 46, 22, 31], deliveryInfo: 'Delivery in Tlemcen and Aïn Témouchent.',
    about: 'A home kitchen in Tlemcen for warm viennoiseries and tamina. Small batches, baked the same morning.', registration: 'RC-13/00-551207A', price: 180,
    products: [['Almond Croissants', 'Baked the same morning', 160, 'piece', 'almond-croissants'], ['Tamina for birth celebrations', 'Semolina, honey and butter', 2400, 'kg', 'tamina']],
    portfolio: [['Almond croissants', 'almond-croissants', 'viennoiseries'], ['Tamina with cinnamon', 'tamina', 'traditional-sweets']],
  },
  {
    number: 2105, name: 'Dar El Halwa Fatima', owner: 'Fatima Zohra Amrani', wilaya: 16, area: 'Hydra', level: 'trusted', rating: 4.9, reviews: 48, onTime: 0.94, capacity: 500, minOrder: 20, lead: [2, 5],
    categories: ['traditional-sweets', 'baklawa', 'makrout', 'dziriates', 'gift-assortments', 'cupcakes'], avatar: 'avatar-fatima', cover: 'hero-spread', delivery: [16, 9, 35], deliveryInfo: 'Delivery in Algiers, Blida and Boumerdès.',
    about: 'I have been making baklawa and makrout for Algiers families for fifteen years. Everything is baked in my kitchen in Hydra with pure honey.', registration: 'RC-16/00-408812A', price: 225,
    products: [
      ['Almond Baklawa', 'Pure honey, whole almonds', 4400, 'kg', 'baklawa-pistachio'], ['Makrout El Louz', 'Soft almond makrout with orange blossom', 3800, 'kg', 'almond-makrout'],
      ['Sablé Gift Box', '24 pieces, ribbon in your colour', 2900, 'from', 'sable-box'],
    ],
    portfolio: [['Pistachio baklawa', 'baklawa-pistachio', 'baklawa'], ['Makrout el louz', 'almond-makrout', 'makrout'], ['Sablés in a gift box', 'sable-box', 'gift-assortments'], ['Eid table', 'hero-spread', 'traditional-sweets'], ['Tamina', 'tamina', 'traditional-sweets']],
  },
  {
    number: 2106, name: 'Dar El Baklawa', owner: 'Farid Zitouni', wilaya: 13, area: 'El Kiffane', level: 'trusted', rating: 4.6, reviews: 27, onTime: 0.89, capacity: 420, minOrder: 50, lead: [3, 7],
    categories: ['baklawa', 'makrout', 'gift-assortments'], cover: 'baklawa-pistachio', delivery: [13, 31, 16, 22, 46], deliveryInfo: 'Delivery across the west. Courier to Algiers.',
    about: 'Large trays of baklawa for weddings and Ramadan, cut and packed in our Tlemcen workshop.', registration: 'RC-13/00-220418B', price: 210,
    products: [['Wedding Baklawa', 'Trays of 200 pieces and more', 3900, 'kg', 'baklawa-tray']], portfolio: [['Baklawa for 400 guests', 'baklawa-tray', 'baklawa']],
  },
  {
    number: 2107, name: 'Maison Yasmine Patisserie', owner: 'Yasmine Cherif', wilaya: 9, area: 'Ouled Yaïch', level: 'trusted', rating: 4.7, reviews: 36, onTime: 0.92, capacity: 300, minOrder: 30, lead: [2, 6],
    categories: ['birthday-cakes', 'cupcakes', 'macarons'], cover: 'chocolate-cupcakes', delivery: [9, 16, 42], deliveryInfo: 'Delivery in Blida, Algiers and Tipaza.',
    about: 'Birthday cakes and dessert tables in Blida. Tell us the theme and we draw it before we bake it.', registration: 'RC-09/00-317754A', price: 250,
    products: [['Themed Birthday Cake', 'Serves 15 or more', 7200, 'from', 'engagement-cake'], ['Chocolate Cupcakes', 'Belgian chocolate ganache', 260, 'piece', 'chocolate-cupcakes']],
    portfolio: [['Chocolate cupcakes', 'chocolate-cupcakes', 'cupcakes'], ['Birthday cake', 'engagement-cake', 'birthday-cakes']],
  },
  {
    number: 2108, name: 'Les Délices de Gouraya', owner: 'Samir Ait Ouali', wilaya: 6, area: 'Ihaddaden', level: 'emerging', rating: 4.5, reviews: 14, onTime: 0.86, capacity: 200, minOrder: 30, lead: [3, 6],
    categories: ['viennoiseries', 'bakery', 'gift-assortments'], cover: 'bakery-interior', delivery: [6, 15, 19], deliveryInfo: 'Delivery in Béjaïa and Tizi Ouzou.',
    about: 'Neighbourhood bakery by the sea. Brioche, croissants and breakfast boxes for offices.', registration: 'RC-06/00-190233A', price: 150,
    products: [['Office Breakfast Box', 'Viennoiseries for 10 people', 3200, 'from', 'dessert-box']], portfolio: [['Our counter in the morning', 'bakery-interior', 'viennoiseries']],
  },
  {
    number: 2109, name: 'Gâteaux Oranais Express', owner: 'Mourad Taleb', wilaya: 31, area: 'Es Senia', level: 'emerging', rating: 3.4, reviews: 9, onTime: 0.55, capacity: 250, minOrder: 20, lead: [1, 3],
    categories: ['birthday-cakes', 'cupcakes'], cover: 'chocolate-cupcakes', delivery: [31], deliveryInfo: 'Delivery in Oran.', status: 'suspended',
    about: 'Quick cakes for every occasion.', registration: 'RC-31/00-700541A', price: 200, products: [], portfolio: [],
  },
  {
    number: 2110, name: 'Atelier Makrout El Bey', owner: 'Nabil Khelifi', wilaya: 25, area: 'Sidi Mabrouk', level: 'emerging', rating: 0, reviews: 0, onTime: 1, capacity: 180, minOrder: 40, lead: [2, 5],
    categories: ['makrout', 'dziriates'], cover: 'almond-makrout', delivery: [25, 43, 19], deliveryInfo: 'Delivery in Constantine, Mila and Sétif.', status: 'pending',
    about: 'Makrout and Constantine specialities, made to order.', registration: 'RC-25/00-491827B', price: 190, products: [], portfolio: [['Makrout el bey', 'almond-makrout', 'makrout']],
  },
];

const FIRST = ['Amel', 'Bilal', 'Chahinez', 'Djamel', 'Farah', 'Hichem', 'Ikram', 'Karima', 'Lamia', 'Malik', 'Nadia', 'Omar', 'Rania', 'Samia', 'Tarek', 'Wassila', 'Yanis', 'Zineb', 'Houda', 'Reda'];
const LAST = ['Ait Ahmed', 'Bouazza', 'Chaoui', 'Djebbar', 'Ferhat', 'Guerfi', 'Hamza', 'Kaci', 'Lounis', 'Mebarki', 'Nouri', 'Ouali', 'Rahmani', 'Saadi', 'Touati', 'Yahiaoui', 'Ziane'];
const REVIEWS_5 = [
  'The taste was exactly like my grandmother used to make. Everything arrived on time and beautifully packaged.',
  'Perfect decoration and very fresh. All our guests asked who made it.',
  'Excellent quality. The bakery sent a sample photo first and listened to every small change we asked for.',
  'Delivered early in the morning, still soft and fresh. The boxes looked elegant.',
  'Delicious and not too sweet. Communication was easy from start to finish.',
  'Beautiful design, the gold details looked amazing in the photos. We will order again.',
  'The quality is consistent, this is our third order. The packaging protects every piece.',
  'So tasty! The honey is real and the almonds are generous. The delivery arrived exactly when promised.',
  'They replied quickly, sent a clear sample photo and the final result was the same as the picture.',
  'Our engagement table was perfect. The colours matched the flowers we chose.',
];
const REVIEWS_4 = [
  'Very tasty and fresh. The delivery was a little late but the bakery warned us.',
  'Good quality and beautiful boxes. A few pieces were smaller than in the sample photo.',
  'Delicious cupcakes. The packaging could be stronger for a long trip, two were damaged.',
  'We loved the taste. The decoration was simple but elegant.',
  'Great communication and fresh pastries. I would have liked more pistachio.',
];
const REVIEWS_LOW = ['The order arrived late and some pieces were broken.', 'The cake was dry and the colours were not what we asked for.', 'Delivery was delayed by two hours and nobody answered my message.'];
const OCCASIONS = ['Engagement', 'Wedding', 'Birthday', 'Eid', 'Office event', 'Henna night', 'Graduation', ''];
const ITEMS: Record<string, [string, string][]> = {
  baklawa: [['Almond baklawa', 'baklawa-pistachio'], ['Pistachio baklawa tray', 'baklawa-tray']], makrout: [['Makrout el louz', 'almond-makrout']], dziriates: [['Dziriates', 'sable-box']],
  cupcakes: [['Vanilla cupcakes', 'ivory-cupcakes'], ['Chocolate cupcakes', 'chocolate-cupcakes'], ['Pistachio cupcakes', 'pistachio-cupcakes']], macarons: [['Macarons and tartelettes', 'modern-pastries']],
  'birthday-cakes': [['Birthday cupcakes and cake', 'engagement-cake']], 'wedding-cakes': [['Wedding dessert pieces', 'celebration-cake']], viennoiseries: [['Almond croissants', 'almond-croissants']],
  'traditional-sweets': [['Traditional sweets mix', 'hero-spread']], 'gift-assortments': [['Gift box assortment', 'dessert-box']], bakery: [['Brioche and sweet breads', 'almond-croissants']],
};
const photo = (name: string) => `/seed/${name}.jpg`;

export async function seedSampleData(db: PrismaClient, uploadDir: string) {
  const [password, pin, unusable] = await Promise.all([hashPassword('Delica2026!'), hashPassword('2580'), hashPassword(randomUUID())]);
  const categories = new Map((await db.category.findMany()).map((c) => [c.slug, c]));
  const categoryId = (slug: string) => categories.get(slug)!.id;

  // People
  const user = (data: Omit<Prisma.UserUncheckedCreateInput, 'passwordHash'>, passwordHash = password) => db.user.create({ data: { ...data, passwordHash } });
  const lead = await user({ role: 'lead_admin', number: 11, fullName: 'Amira Mansouri', email: 'admin@delica.test', wilayaCode: 16, createdAt: at(-420) });
  const admin = await user({ role: 'admin', number: 12, fullName: 'Yacine Brahimi', email: 'yacine@delica.test', wilayaCode: 16, createdAt: at(-400) });
  const [amira, salma, mehdi, kenza, sofiane, yacine] = await Promise.all([
    user({ role: 'customer', number: 8101, fullName: 'Amira Benali', email: 'amira@delica.test', phone: phone(101), wilayaCode: 16, address: '14 Rue Didouche Mourad, Algiers', createdAt: at(-310) }),
    user({ role: 'customer', number: 8102, fullName: 'Salma Bencherif', email: 'salma@delica.test', phone: phone(102), wilayaCode: 16, address: '3 Chemin des Glycines, Algiers', createdAt: at(-250) }),
    user({ role: 'customer', number: 8103, fullName: 'Mehdi Larbi', email: 'mehdi@delica.test', phone: phone(103), wilayaCode: 31, address: '22 Boulevard de la Soummam, Oran', createdAt: at(-190) }),
    user({ role: 'customer', number: 8104, fullName: 'Kenza Hamdi', email: 'kenza@delica.test', phone: phone(104), wilayaCode: 25, address: '7 Rue Larbi Ben M’hidi, Constantine', createdAt: at(-140) }),
    user({ role: 'customer', number: 8105, fullName: 'Sofiane Merad', email: 'sofiane@delica.test', phone: phone(105), wilayaCode: 9, address: 'Cité 200 logements, Blida', status: 'flagged', createdAt: at(-90) }),
    user({ role: 'customer', number: 8106, fullName: 'Yacine Mansouri', email: 'yacine.m@delica.test', phone: phone(106), wilayaCode: 13, address: 'Mansourah, Tlemcen', createdAt: at(-60) }),
  ]);
  const others = Array.from({ length: 190 }, (_, i) => {
    const [first, last] = [pick(FIRST), pick(LAST)];
    return {
      id: randomUUID(), number: 8200 + i, role: 'customer' as const, fullName: `${first} ${last}`, email: `${slugify(`${first} ${last}`)}${i}@delica.test`, passwordHash: unusable,
      wilayaCode: pick([16, 16, 16, 31, 31, 25, 25, 13, 9, 6, 19, 35, 23]), createdAt: at(-between(5, 380)),
    };
  });
  await db.user.createMany({ data: others });

  // Bakeries
  await mkdir(uploadDir, { recursive: true });
  interface Baker { id: string; ownerId: string; name: string; seed: BakerySeed }
  const bakery: Record<number, Baker> = {};
  for (const [index, seed] of BAKERIES.entries()) {
    const owner = await user({
      role: 'owner', number: 7001 + index, fullName: seed.owner, phone: phone(seed.number === 2105 ? 1 : index + 10), wilayaCode: seed.wilaya, createdAt: at(-(seed.status === 'pending' ? 2 : 395 - index * 9)),
    }, pin);
    const documentId = randomUUID();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200"><rect width="900" height="1200" fill="#fff"/><g font-family="Arial" fill="#333"><text x="80" y="140" font-size="40" font-weight="bold">SAMPLE REGISTER EXTRACT</text><text x="80" y="200" font-size="26">For demonstration only. Not an official document.</text><text x="80" y="330" font-size="30">Business: ${seed.name.replace('&', '&amp;')}</text><text x="80" y="390" font-size="30">Owner: ${seed.owner}</text><text x="80" y="450" font-size="30">Register no.: ${seed.registration}</text></g></svg>`;
    await sharp(Buffer.from(svg)).webp().toFile(join(uploadDir, `${documentId}.webp`));
    await db.media.create({ data: { id: documentId, ownerId: owner.id, key: `${documentId}.webp`, name: 'register-extract.webp', mime: 'image/webp', type: 'photo', size: 20_000, isPrivate: true } });
    const row = await db.business.create({
      data: {
        number: seed.number, ownerId: owner.id, slug: slugify(seed.name), name: seed.name, about: seed.about, wilayaCode: seed.wilaya, area: seed.area, registrationNo: seed.registration,
        documentId, docsVerifiedAt: seed.status === 'pending' ? null : at(-390 + index * 9), status: seed.status ?? 'approved', level: seed.level, weeklyCapacity: seed.capacity, minOrder: seed.minOrder,
        leadDaysMin: seed.lead[0], leadDaysMax: seed.lead[1], deliveryInfo: seed.deliveryInfo, deliveryWilayas: seed.delivery, avatarUrl: seed.avatar ? photo(seed.avatar) : null, coverUrl: photo(seed.cover),
        onboardingStep: 4, createdAt: owner.createdAt, availability: seed.number === 2104 ? 'limited' : 'available',
        statusReason: seed.status === 'suspended' ? 'Repeated late deliveries and two unanswered disputes.' : null,
        categories: { create: seed.categories.map((slug) => ({ categoryId: categoryId(slug) })) },
        products: { create: seed.products.map(([name, description, price, unit, image], i) => ({ name, description, price, unit, imageUrl: photo(image), createdAt: at(-200 + i) })) },
        posts: { create: seed.portfolio.map(([title, image, slug], i) => ({ title, mediaUrl: photo(image), categoryId: categoryId(slug), createdAt: at(-6 - i * 12) })) },
      },
    });
    bakery[seed.number] = { id: row.id, ownerId: owner.id, name: row.name, seed };
  }
  const [yasmina, bahdja, zellige, koujina, fatima, baklawa, blida, , express] = Object.values(bakery);

  // A year of completed single-bakery orders, one review each
  const history = { orders: [] as Prisma.OrderCreateManyInput[], allocations: [] as Prisma.AllocationCreateManyInput[], samples: [] as Prisma.SampleCreateManyInput[], reviews: [] as Prisma.ReviewCreateManyInput[] };
  const regulars = [salma, mehdi, kenza, yacine];
  const jobs = Object.values(bakery).flatMap((b) => {
    const { rating, reviews } = b.seed;
    const missing = Math.round((5 - rating) * reviews);
    return Array.from({ length: reviews }, (_, i) => ({ b, days: between(4, 360) * (random() < 0.35 ? 0.35 : 1), low: rating < 4 && i < missing / 3, four: rating >= 4 && i < missing }));
  }).sort((x, y) => y.days - x.days);
  const late = new Map<string, number>();
  for (const [index, { b, days, low, four }] of jobs.entries()) {
    const customer = random() < 0.08 ? pick(regulars) : others[Math.floor(random() ** 1.6 * others.length)]!;
    const slug = pick(b.seed.categories);
    const [item, image] = pick(ITEMS[slug] ?? ITEMS['traditional-sweets']!);
    const quantity = between(2, 14) * 20;
    const total = Math.round((quantity * b.seed.price * (0.85 + random() * 0.3)) / 100) * 100;
    const [orderId, allocationId] = [randomUUID(), randomUUID()];
    const deadlineAt = at(-Math.max(1.2, days), 15);
    const seen = (late.get(b.id) ?? 0) + (1 - b.seed.onTime);
    const isLate = seen >= 1;
    late.set(b.id, isLate ? seen - 1 : seen);
    const deliveredAt = new Date(deadlineAt.getTime() + (isLate ? between(2, 5) : -between(3, 20)) * HOUR);
    const createdAt = new Date(deadlineAt.getTime() - between(5, 14) * DAY);
    const rating = low ? between(1, 2) : four ? 4 : 5;
    history.orders.push({
      id: orderId, number: 3900 + index, customerId: customer.id, categoryId: categoryId(slug), item, quantity, budgetMin: Math.round(total * 0.8), budgetMax: total, total, deadlineAt, wilayaCode: b.seed.wilaya,
      fulfilment: random() < 0.7 ? 'delivery' : 'pickup', address: 'City centre', stage: 'completed', completedAt: deliveredAt, createdAt, updatedAt: deliveredAt,
    });
    history.allocations.push({
      id: allocationId, orderId, businessId: b.id, quantity, amount: total, reason: 'Best match for this order.', response: 'accepted', respondBy: new Date(createdAt.getTime() + DAY), respondedAt: new Date(createdAt.getTime() + 3 * HOUR),
      productionStatus: 'delivered', deadlineAt, deliveredAt, createdAt, updatedAt: deliveredAt,
    });
    history.samples.push({ allocationId, revision: 1, title: 'First sample', mediaUrl: photo(image), status: 'approved', reviewedAt: new Date(createdAt.getTime() + 2 * DAY), createdAt: new Date(createdAt.getTime() + DAY) });
    history.reviews.push({
      number: 100 + index, allocationId, orderId, businessId: b.id, customerId: customer.id, rating, body: pick(low ? REVIEWS_LOW : four ? REVIEWS_4 : REVIEWS_5), occasion: pick(OCCASIONS),
      photos: random() < 0.3 && !low ? [photo(image)] : [], createdAt: new Date(Math.min(now - HOUR, deliveredAt.getTime() + between(6, 60) * HOUR)),
      ...(random() < 0.4 && { reply: 'Thank you so much! It was a pleasure to bake for you.', repliedAt: new Date(Math.min(now, deliveredAt.getTime() + 3 * DAY)) }),
    });
  }
  await db.order.createMany({ data: history.orders });
  await db.allocation.createMany({ data: history.allocations });
  await db.sample.createMany({ data: history.samples });
  await db.review.createMany({ data: history.reviews });

  // Orders in progress
  interface ShareSeed {
    b: Baker; quantity: number; response?: OfferResponse; status?: ProductionStatus; samples?: [SampleStatus, string, string?, string?][]; note?: string; declineReason?: string; replaces?: number; reason?: string; hours?: number;
  }
  interface OrderSeed {
    number: number; customer: { id: string; wilayaCode: number | null; address: string | null }; category: string; item: string; quantity: number; total: number; days: number; age: number; stage: OrderStage;
    details?: Partial<Prisma.OrderUncheckedCreateInput>; image?: string; shares: ShareSeed[]; considered?: Baker[]; flagged?: [Baker, string][];
  }
  const createOrder = async (o: OrderSeed) => {
    const active = o.shares.filter((s) => !['declined', 'expired', 'replaced'].includes(s.response ?? 'accepted'));
    const amounts = active.length ? splitAmount(o.total, active.map((s) => s.quantity)) : [];
    const deadlineAt = at(o.days, 10);
    const createdAt = at(-o.age);
    const order = await db.order.create({
      data: {
        number: o.number, customerId: o.customer.id, categoryId: categoryId(o.category), item: o.item, quantity: o.quantity, budgetMin: Math.round((o.total * 0.85) / 500) * 500, budgetMax: o.total, total: o.total,
        deadlineAt, wilayaCode: o.customer.wilayaCode!, address: o.customer.address ?? '', stage: o.stage, createdAt, completedAt: o.stage === 'completed' ? at(o.days) : null, ...o.details,
        ...(o.image && { attachments: { create: { url: photo(o.image), name: 'inspiration.jpg', type: 'photo' } } }),
      },
    });
    const reasonFor = (b: Baker) => `Specializes in ${categories.get(o.category)!.name.toLowerCase()}. ${b.seed.level[0]!.toUpperCase()}${b.seed.level.slice(1)} level, ${Math.round(b.seed.onTime * 100)}% on time.`;
    const score = (i: number) => Math.round((0.94 - i * 0.05) * 1000) / 1000;
    const breakdown = { specialization: 1, capacity: 0.8, reputation: 0.95, proximity: 0.9 };
    const list = [
      ...o.shares.filter((s) => s.replaces === undefined).map((s) => ({ b: s.b, qty: s.quantity, validation: 'selected' as const, reason: s.reason ?? reasonFor(s.b) })),
      ...(o.considered ?? []).map((b) => ({ b, qty: 0, validation: 'considered' as const, reason: reasonFor(b) })),
      ...(o.flagged ?? []).map(([b, reason]) => ({ b, qty: 0, validation: 'flagged' as const, reason })),
    ];
    await db.matchingRun.create({
      data: {
        orderId: order.id, quantity: o.quantity, weights: { ...MATCH_WEIGHTS }, outcome: o.shares.length ? 'proposed' : 'conflict', createdAt,
        candidates: { create: list.map((c, i) => ({ businessId: c.b.id, capacity: c.b.seed.capacity, available: c.validation === 'flagged' ? 40 : c.b.seed.capacity - 60, score: score(i), breakdown, proposedQty: c.qty, validation: c.validation, reason: c.reason })) },
      },
    });
    const ids: string[] = [];
    for (const share of o.shares) {
      const index = active.indexOf(share);
      const amount = index >= 0 ? amounts[index]! : Math.round((o.total * share.quantity) / o.quantity);
      const response = share.response ?? 'accepted';
      const row = await db.allocation.create({
        data: {
          orderId: order.id, businessId: share.b.id, quantity: share.quantity, amount, reason: share.reason ?? reasonFor(share.b), response, declineReason: share.declineReason ?? null,
          respondBy: new Date(response === 'pending' ? now + (share.hours ?? 20) * HOUR : createdAt.getTime() + DAY), respondedAt: response === 'pending' ? null : new Date(createdAt.getTime() + 4 * HOUR),
          productionStatus: share.status ?? 'not_started', deadlineAt: new Date(deadlineAt.getTime() - 3 * HOUR), deliveredAt: share.status === 'delivered' ? new Date(deadlineAt.getTime() - 4 * HOUR) : null,
          replacesId: share.replaces === undefined ? null : ids[share.replaces]!, createdAt,
          samples: {
            create: (share.samples ?? []).map(([status, image, caption, note], i) => ({
              revision: i + 1, title: i ? `Revision ${i + 1}` : 'First sample', mediaUrl: photo(image), caption: caption ?? '', status, customerNote: note ?? null,
              reviewedAt: status === 'awaiting_review' ? null : at(-Math.max(0.6, o.age - 2 - i)), createdAt: at(-Math.max(0.2, o.age - 1 - i)),
            })),
          },
          ...(share.status && share.status !== 'not_started' && { updates: { create: { status: share.status, note: share.note ?? '', createdAt: share.status === 'delivered' ? new Date(deadlineAt.getTime() - 4 * HOUR) : at(-0.12) } } }),
        },
      });
      ids.push(row.id);
    }
    return { ...order, ids };
  };

  const production = await createOrder({
    number: 4821, customer: amira, category: 'baklawa', item: 'Engagement baklawa assortment', quantity: 500, total: 125_000, days: 3, age: 9, stage: 'production', image: 'baklawa-pistachio',
    details: { guests: 125, flavors: 'Almond and pistachio', colors: 'Ivory and gold', decorations: 'Gold leaf on half of the pieces', requirements: 'Pure honey only. 50 pieces without nuts.', sizeWeight: 'Small, about 25 g each' },
    shares: [
      { b: yasmina!, quantity: 220, status: 'completed', samples: [['approved', 'baklawa-pistachio', 'Almond baklawa with gold leaf, as you asked.']], note: 'All pieces are baked. We are packing them now.' },
      { b: fatima!, quantity: 160, status: 'in_progress', samples: [['needs_modification', 'baklawa-tray', 'First try with pistachio.', 'Please make the pieces a little smaller.'], ['approved', 'baklawa-pistachio', 'Smaller pieces, same recipe.']], note: 'First 80 pieces are in the oven.' },
      { b: zellige!, quantity: 120, status: 'ready_for_delivery', samples: [['approved', 'baklawa-tray', 'Mixed tray sample.']], note: 'Packed in ivory boxes and ready.' },
    ], considered: [baklawa!],
  });
  const approval = await createOrder({
    number: 4836, customer: amira, category: 'cupcakes', item: 'Ivory and gold cupcakes', quantity: 500, total: 140_000, days: 8, age: 4, stage: 'approval', image: 'ivory-cupcakes',
    details: { guests: 250, flavors: 'Vanilla and pistachio', fillings: 'Raspberry', colors: 'Ivory, gold and dusty rose', decorations: 'Small sugar pearls', requirements: 'No alcohol in flavourings.', instructions: 'Deliver to the back entrance of the hall.' },
    shares: [
      { b: yasmina!, quantity: 200, samples: [['approved', 'ivory-cupcakes', 'Vanilla with silky ivory buttercream.']] },
      { b: bahdja!, quantity: 180, samples: [['awaiting_review', 'pistachio-cupcakes', 'Pistachio sponge with gold sugar pearls.']] },
      { b: blida!, quantity: 120, samples: [['needs_modification', 'chocolate-cupcakes', 'Cupcake with raspberry filling.', 'The colour is too dark. Please match the ivory of the first sample.']] },
    ], considered: [fatima!, koujina!],
  });
  await createOrder({
    number: 4844, customer: amira, category: 'gift-assortments', item: 'Wedding gift boxes with sablés and makrout', quantity: 300, total: 96_000, days: 14, age: 1, stage: 'awaiting_bakeries', image: 'sable-box',
    details: { unit: 'boxes', flavors: 'Almond, lemon', decorations: 'Purple ribbon with the names Amira & Rayan' },
    shares: [
      { b: zellige!, quantity: 130 }, { b: baklawa!, quantity: 90, response: 'declined', declineReason: 'I am fully booked' }, { b: fatima!, quantity: 80, response: 'pending', hours: 21 },
      { b: bakery[2108]!, quantity: 90, response: 'pending', replaces: 1, hours: 23 },
    ], considered: [bakery[2108]!],
  });
  const waitingReview = await createOrder({
    number: 4790, customer: amira, category: 'birthday-cakes', item: 'Chocolate birthday cake and cupcakes', quantity: 60, total: 21_600, days: -6, age: 16, stage: 'completed', image: 'chocolate-cupcakes',
    shares: [{ b: bahdja!, quantity: 60, status: 'delivered', samples: [['approved', 'chocolate-cupcakes', 'Dark chocolate ganache.']], note: 'Delivered.' }],
  });
  const reviewed = await createOrder({
    number: 4712, customer: amira, category: 'traditional-sweets', item: 'Eid sweets for the family', quantity: 120, total: 32_400, days: -70, age: 78, stage: 'completed', image: 'hero-spread',
    shares: [{ b: fatima!, quantity: 120, status: 'delivered', samples: [['approved', 'hero-spread', 'A mix of our classics.']], note: 'Delivered.' }],
  });
  await createOrder({ number: 4733, customer: amira, category: 'viennoiseries', item: 'Breakfast croissants', quantity: 80, total: 14_400, days: -40, age: 50, stage: 'cancelled', details: { cancelReason: 'The event was moved to another month.' }, shares: [{ b: koujina!, quantity: 80 }] });

  // Work for the demo baker
  await createOrder({ number: 4846, customer: salma, category: 'baklawa', item: 'Engagement baklawa', quantity: 80, total: 18_000, days: 6, age: 0.1, stage: 'awaiting_bakeries', image: 'baklawa-pistachio',
    details: { flavors: 'Almond', requirements: 'Less sugar in the syrup, please.', decorations: 'One almond on each piece', sizeWeight: 'Small pieces' }, shares: [{ b: fatima!, quantity: 80, response: 'pending', hours: 22 }], considered: [zellige!, baklawa!] });
  await createOrder({ number: 4841, customer: sofiane, category: 'makrout', item: 'Makrout el louz', quantity: 150, total: 33_000, days: 10, age: 0.4, stage: 'awaiting_bakeries', shares: [{ b: fatima!, quantity: 150, response: 'pending', hours: 14 }], considered: [zellige!] });
  await createOrder({ number: 4829, customer: salma, category: 'gift-assortments', item: 'Sablé gift boxes', quantity: 40, total: 26_000, days: 5, age: 3, stage: 'sampling', image: 'sable-box', details: { unit: 'boxes', colors: 'Lilac ribbon' }, shares: [{ b: fatima!, quantity: 40 }] });
  await createOrder({ number: 4825, customer: mehdi, category: 'dziriates', item: 'Dziriates with lemon', quantity: 100, total: 21_000, days: 2, age: 6, stage: 'production', details: { fulfilment: 'pickup' }, shares: [{ b: fatima!, quantity: 100, samples: [['approved', 'sable-box', 'Lemon dziriates with glaze.']] }] });

  // Cases for the admin console
  await createOrder({ number: 4847, customer: yacine, category: 'baklawa', item: 'Baklawa for a wedding of 800 guests', quantity: 3200, total: 720_000, days: 9, age: 0.2, stage: 'matching', details: { flag: 'capacity_alert', guests: 800 }, shares: [],
    considered: [baklawa!, zellige!, fatima!, yasmina!], flagged: [[koujina!, 'Over capacity: 40 free this week'], [express!, 'Does not deliver to this wilaya']] });
  const disputed = await createOrder({ number: 4768, customer: salma, category: 'cupcakes', item: 'Cupcakes for a graduation', quantity: 100, total: 28_000, days: -3, age: 14, stage: 'completed', shares: [{ b: bahdja!, quantity: 100, status: 'delivered', samples: [['approved', 'pistachio-cupcakes']] }] });
  const lateOrder = await createOrder({ number: 4751, customer: mehdi, category: 'birthday-cakes', item: 'Birthday cake for 40 guests', quantity: 1, total: 16_000, days: -4, age: 15, stage: 'completed', details: { unit: 'cakes' }, shares: [{ b: bakery[2107]!, quantity: 1, status: 'delivered', samples: [['approved', 'engagement-cake']] }] });
  const settled = await createOrder({ number: 4702, customer: kenza, category: 'baklawa', item: 'Baklawa for Mawlid', quantity: 200, total: 46_000, days: -48, age: 60, stage: 'completed', shares: [{ b: zellige!, quantity: 200, status: 'delivered', samples: [['approved', 'baklawa-tray']] }] });
  const dispute = (data: Prisma.DisputeUncheckedCreateInput, messages: [string, string, number][]) =>
    db.dispute.create({ data: { ...data, messages: { create: messages.map(([senderId, body, days]) => ({ senderId, body, createdAt: at(days) })) } } });
  await dispute({ number: 881, orderId: disputed.id, allocationId: disputed.ids[0]!, openedById: salma.id, title: '20 cupcakes were damaged on arrival', claimedAmount: 5600, status: 'under_review', slaDueAt: at(1.1), createdAt: at(-0.9) }, [
    [salma.id, 'One of the boxes was crushed. About 20 cupcakes could not be served. I have photos.', -0.9], [bahdja!.ownerId, 'We are sorry. The courier told us the box fell. We can refund the damaged pieces.', -0.6]]);
  await dispute({ number: 879, orderId: lateOrder.id, allocationId: lateOrder.ids[0]!, openedById: mehdi.id, title: 'The cake came three hours late', claimedAmount: 8000, status: 'escalated', slaDueAt: at(-0.6), createdAt: at(-2.6) }, [
    [mehdi.id, 'The party started at 15:00 and the cake arrived at 18:00. Nobody answered the phone.', -2.6]]);
  await dispute({
    number: 862, orderId: settled.id, allocationId: settled.ids[0]!, openedById: kenza.id, title: 'Fewer pieces than ordered', claimedAmount: 4600, status: 'resolved', slaDueAt: at(-44), createdAt: at(-46), outcome: 'partial_refund', refundAmount: 4600,
    decisionReason: 'Photos show 180 pieces. The bakery agreed to refund the missing 20.', decidedById: admin.id, decidedAt: at(-45),
  }, [[kenza.id, 'I counted 180 pieces instead of 200.', -46], [zellige!.ownerId, 'That is our mistake, we will refund the difference.', -45.5]]);

  // Reviews of the named orders, and content reports
  const review = (order: { id: string; ids: string[] }, b: Baker, customerId: string, data: Pick<Prisma.ReviewUncheckedCreateInput, 'number' | 'rating' | 'body' | 'occasion' | 'photos' | 'createdAt' | 'reply'>) =>
    db.review.create({ data: { ...data, orderId: order.id, allocationId: order.ids[0]!, businessId: b.id, customerId } });
  await review(reviewed, fatima!, amira.id, { number: 912, rating: 5, occasion: 'Eid', photos: [photo('hero-spread')], createdAt: at(-68), body: 'The whole family loved it. The makrout melted in the mouth and everything was fresh and beautifully packed.', reply: 'Saha Eidkoum Amira! Thank you for trusting my kitchen.' });
  const reported = await review(lateOrder, bakery[2107]!, mehdi.id, { number: 921, rating: 1, occasion: 'Birthday', photos: [], createdAt: at(-2.5), body: 'Very late and nobody answered. Call me and I will tell you a better place, I can sell you cakes cheaper.' });
  const moment = await db.review.findFirstOrThrow({ where: { businessId: yasmina!.id, photos: { isEmpty: false } }, orderBy: { createdAt: 'desc' } });
  const post = await db.portfolioPost.findFirstOrThrow({ where: { businessId: baklawa!.id } });
  await db.contentReport.createMany({
    data: [
      { target: 'review', reviewId: reported.id, reporterId: bakery[2107]!.ownerId, reason: 'Off-platform contact', details: 'This customer uses the review to sell their own cakes.', createdAt: at(-1.4) },
      { target: 'moment', reviewId: moment.id, reporterId: kenza.id, reason: 'Not a real photo of the order', details: 'I saw this photo on another page.', createdAt: at(-0.8) },
      { target: 'portfolio_photo', postId: post.id, reporterId: zellige!.ownerId, reason: 'Not a real photo of the order', details: 'This is a photo of our tray, not theirs.', createdAt: at(-0.5) },
    ],
  });

  // Admin history
  await db.levelChange.createMany({
    data: [
      { businessId: yasmina!.id, from: 'trusted', to: 'premium', adminId: lead.id, reason: 'Reached 4.9 stars, more than 30 orders and 97% on time.', createdAt: at(-92) },
      { businessId: fatima!.id, from: 'emerging', to: 'trusted', adminId: admin.id, reason: 'Ten completed orders with excellent reviews.', createdAt: at(-150) },
      { businessId: express!.id, from: 'trusted', to: 'emerging', adminId: lead.id, reason: 'Repeated late deliveries during November.', createdAt: at(-21) },
    ],
  });
  await db.auditLog.createMany({
    data: [
      { actorId: lead.id, action: 'business.level', targetType: 'business', targetId: yasmina!.id, targetLabel: 'BO-2101 · Atelier Yasmina', reason: 'Reached 4.9 stars, more than 30 orders and 97% on time.', createdAt: at(-92) },
      { actorId: admin.id, action: 'dispute.decide', targetType: 'dispute', targetId: settled.id, targetLabel: 'DSP-862 · Fewer pieces than ordered', reason: 'Photos show 180 pieces. The bakery agreed to refund the missing 20.', createdAt: at(-45) },
      { actorId: lead.id, action: 'business.suspend', targetType: 'business', targetId: express!.id, targetLabel: 'BO-2109 · Gâteaux Oranais Express', reason: 'Repeated late deliveries and two unanswered disputes.', createdAt: at(-20) },
      { actorId: admin.id, action: 'customer.flag', targetType: 'customer', targetId: sofiane.id, targetLabel: 'CUS-8105 · Sofiane Merad', reason: 'Three cancelled orders in two weeks. Keep an eye on this account.', createdAt: at(-12) },
      { actorId: lead.id, action: 'announcement.send', targetType: 'announcement', targetId: 'winter', targetLabel: 'Plan ahead for the wedding season', reason: 'Sent to all business owners', createdAt: at(-9) },
    ],
  });
  const announce = async (data: Omit<Prisma.AnnouncementUncheckedCreateInput, 'authorId'>, userIds: string[], readEvery: number) => {
    const row = await db.announcement.create({ data: { ...data, authorId: lead.id } });
    await db.notification.createMany({
      data: userIds.map((userId, i) => ({ userId, announcementId: row.id, type: 'announcement', title: row.headline, body: row.body, createdAt: row.sentAt!, readAt: i % readEvery ? at(-1) : null })),
    });
  };
  const owners = Object.values(bakery).map((b) => b.ownerId);
  await announce({ audience: 'all_owners', headline: 'Plan ahead for the wedding season', body: 'Orders double in the coming weeks. Update your weekly capacity so that we only send you what you can bake.', status: 'sent', sentAt: at(-9), createdAt: at(-9) }, owners, 5);
  await announce({ audience: 'all_customers', headline: 'Order early for large events', body: 'For more than 300 pieces, send your request at least ten days before the event.', status: 'sent', sentAt: at(-16), createdAt: at(-16) }, [amira, salma, mehdi, kenza, yacine, ...others].map((u) => u.id), 3);
  await db.announcement.create({ data: { authorId: admin.id, audience: 'all_owners', headline: 'New: send a video sample', body: 'You can now film your sample. Customers approve videos faster than photos.', createdAt: at(-1) } });
  await db.notification.createMany({
    data: [
      { userId: amira.id, type: 'sample', title: 'Pâtisserie El Bahdja sent a sample', body: 'Look at it and approve it, or ask for a change.', link: `/orders/${approval.id}/samples`, createdAt: at(-0.2) },
      { userId: amira.id, type: 'order', title: 'Maison Zellige & Sucre: ready for delivery', body: '120 pieces of Engagement baklawa assortment', link: `/orders/${production.id}/tracking`, createdAt: at(-0.12) },
      { userId: amira.id, type: 'order', title: 'Your order is complete', body: 'Share a photo and rate each bakery.', link: `/orders/${waitingReview.id}/review`, createdAt: at(-5.8), readAt: at(-5) },
      { userId: fatima!.ownerId, type: 'opportunity', title: 'New order: 80 pieces (18,000 DZD)', body: 'Engagement baklawa', link: '/opportunities', createdAt: at(-0.1) },
      { userId: fatima!.ownerId, type: 'sample', title: 'Your sample was approved', body: 'Dziriates with lemon: you can start baking.', link: '/orders', createdAt: at(-1.2) },
    ],
  });
  for (const b of Object.values(bakery)) await refreshReputation(db, b.id);
}
