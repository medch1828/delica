import { z } from 'zod';
import { normalizePhone } from './format';
import { AUDIENCES, AVAILABILITY, DISPUTE_OUTCOMES, LEVELS, PRODUCTION_STATUSES, UNITS, keysOf } from './labels';

const text = (max: number) => z.string().trim().max(max, `Use ${max} characters or fewer`);
const required = (label: string, min = 2, max = 120) =>
  text(max).min(min, min > 2 ? `${label} needs at least ${min} characters` : `Enter ${label.toLowerCase()}`);
const id = z.uuid();
const wilayaCode = z.coerce.number({ error: 'Choose a wilaya' }).int().min(1, 'Choose a wilaya').max(58);
const whole = (label: string, min: number, max: number) =>
  z.coerce.number({ error: `Enter ${label}` }).int('Use a whole number').min(min, `${label[0]!.toUpperCase()}${label.slice(1)} must be at least ${min}`).max(max, `The most we accept is ${max.toLocaleString('en-US')}`);

export const phoneSchema = z.string().trim().transform((value, ctx) => {
  const phone = normalizePhone(value);
  if (phone) return phone;
  ctx.addIssue({ code: 'custom', message: 'Enter an Algerian mobile number, like 0550 12 34 56' });
  return z.NEVER;
});
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email('Enter an email like name@example.dz'));
export const passwordSchema = z.string().min(8, 'Use at least 8 characters').max(128);
export const pinSchema = z.string().regex(/^\d{4}$/, 'Use exactly 4 digits')
  .refine((pin) => !/^(\d)\1{3}$/.test(pin) && pin !== '1234', 'Choose a PIN that is harder to guess');
/** Admin actions are logged, so they always need a real explanation. */
export const reasonSchema = text(500).min(10, 'Explain the reason in at least 10 characters');

// Auth
export const registerCustomerSchema = z.object({
  role: z.literal('customer'),
  fullName: required('Your full name'),
  email: emailSchema,
  phone: phoneSchema.optional().or(z.literal('').transform(() => undefined)),
  wilayaCode,
  password: passwordSchema,
});
export const registerOwnerSchema = z.object({
  role: z.literal('owner'),
  fullName: required('Your full name'),
  phone: phoneSchema,
  wilayaCode,
  password: pinSchema,
});
export const registerSchema = z.discriminatedUnion('role', [registerCustomerSchema, registerOwnerSchema]);
export const loginSchema = z.object({
  identifier: z.string().trim().min(3, 'Enter your email or phone number').max(200),
  password: z.string().min(1, 'Enter your password').max(128),
});
export const codeSchema = z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code');
export const verifyLoginSchema = z.object({ challengeId: id, code: codeSchema });
export const forgotSchema = z.object({ identifier: loginSchema.shape.identifier });
export const resetSchema = z.object({
  identifier: loginSchema.shape.identifier,
  code: codeSchema,
  password: z.string().min(4).max(128),
});
export const settingsSchema = z.object({
  simpleMode: z.boolean(),
  textSize: z.enum(['normal', 'large', 'extra']),
  confirmActions: z.boolean(),
  announcements: z.boolean(),
});
export type Settings = z.infer<typeof settingsSchema>;
export const DEFAULT_SETTINGS: Settings = {
  simpleMode: false, textSize: 'normal', confirmActions: true, announcements: true,
};
export const updateMeSchema = z.object({
  fullName: required('Your full name'),
  email: emailSchema.nullable(),
  phone: phoneSchema.nullable(),
  wilayaCode,
  address: text(200),
  settings: settingsSchema.partial(),
}).partial();
export const changePasswordSchema = z.object({ current: z.string().min(1, 'Enter your current password'), next: z.string().min(4).max(128) });

// Orders
const HOUR = 3_600_000;
export const orderSchema = z.object({
  item: required('What you would like', 3),
  categoryId: id.nullish(),
  quantity: whole('a quantity', 1, 50_000),
  unit: z.enum(keysOf(UNITS)).default('pieces'),
  guests: z.coerce.number().int().min(1).max(20_000).nullish(),
  sizeWeight: text(200).default(''),
  flavors: text(200).default(''),
  fillings: text(200).default(''),
  colors: text(200).default(''),
  decorations: text(200).default(''),
  requirements: text(1000).default(''),
  budgetMin: whole('your lowest budget', 0, 100_000_000),
  budgetMax: whole('your budget', 500, 100_000_000),
  deadlineAt: z.iso.datetime({ offset: true, error: 'Choose a date and time' })
    .refine((value) => new Date(value).getTime() > Date.now() + 24 * HOUR, 'Choose a time at least 24 hours from now')
    .refine((value) => new Date(value).getTime() < Date.now() + 365 * 24 * HOUR, 'Choose a date within the next year'),
  fulfilment: z.enum(['delivery', 'pickup']),
  address: text(200).default(''),
  wilayaCode,
  instructions: text(500).default(''),
  attachmentIds: z.array(id).max(6, 'Add up to 6 files').default([]),
  preferredBusinessId: id.nullish(),
}).superRefine((order, ctx) => {
  if (order.budgetMax < order.budgetMin) ctx.addIssue({ code: 'custom', path: ['budgetMax'], message: 'The highest budget must be above the lowest' });
  if (order.fulfilment === 'delivery' && order.address.length < 5) ctx.addIssue({ code: 'custom', path: ['address'], message: 'Enter the delivery address' });
});
export type OrderInput = z.infer<typeof orderSchema>;
export const cancelOrderSchema = z.object({ reason: text(300).default('') });
export const sampleDecisionSchema = z.object({
  decision: z.enum(['approve', 'request_changes', 'reject']),
  note: text(500).default(''),
}).refine((value) => value.decision === 'approve' || value.note.length >= 5, { path: ['note'], message: 'Tell the bakery what to change' });
export const reviewSchema = z.object({
  allocationId: id,
  rating: z.number().int().min(1, 'Choose a rating').max(5),
  body: required('Your review', 10, 1000),
  occasion: text(60).default(''),
  photoIds: z.array(id).max(4).default([]),
});
export const disputeSchema = z.object({
  allocationId: id,
  title: required('A short title', 5),
  claimedAmount: z.coerce.number().int().min(0).default(0),
  message: required('What happened', 10, 1000),
});
export const messageSchema = z.object({ body: required('A message', 1, 1000) });
export const reportSchema = z.object({
  target: z.enum(['review', 'portfolio_photo']),
  targetId: id,
  reason: required('A reason', 3, 80),
  details: text(500).default(''),
});

// Bakers
export const businessSchema = z.object({
  name: required('Your business name'),
  about: text(1000),
  area: required('Your area'),
  wilayaCode,
  categoryIds: z.array(id).min(1, 'Choose at least one speciality').max(20),
  weeklyCapacity: whole('your weekly capacity', 1, 100_000),
  minOrder: whole('your smallest order', 1, 10_000),
  leadDaysMin: whole('the shortest notice', 0, 60),
  leadDaysMax: whole('the longest notice', 0, 90),
  availability: z.enum(keysOf(AVAILABILITY)),
  deliveryInfo: text(200),
  deliveryWilayas: z.array(wilayaCode).max(58),
  registrationNo: required('Your register number', 5, 40),
  avatarId: id,
  coverId: id,
  documentId: id,
  onboardingStep: z.number().int().min(1).max(4),
}).partial();
export const declineSchema = z.object({ reason: required('A reason', 3, 200) });
export const statusSchema = z.object({
  status: z.enum(keysOf(PRODUCTION_STATUSES)),
  note: text(300).default(''),
  version: z.number().int(),
});
export const sampleSchema = z.object({ mediaId: id, title: text(80).default(''), caption: text(300).default('') });
export const portfolioSchema = z.object({ mediaId: id, title: required('A title', 2, 80), categoryId: id.nullish() });
export const productSchema = z.object({
  name: required('A name', 2, 80),
  description: text(200).default(''),
  price: whole('a price', 1, 10_000_000),
  unit: z.enum(['from', 'kg', 'piece']),
  minQuantity: whole('a minimum', 1, 10_000).default(1),
  imageId: id.nullish(),
});
export const replySchema = z.object({ reply: required('Your reply', 2, 500) });

// Admin
export const businessActionSchema = z.object({
  action: z.enum(['verify_docs', 'approve', 'reject', 'suspend', 'reinstate']),
  reason: reasonSchema,
});
export const customerActionSchema = z.object({
  action: z.enum(['suspend', 'reinstate', 'flag', 'reset_password']),
  reason: reasonSchema,
});
export const categorySchema = z.object({
  parentId: id.nullish(),
  name: required('A name', 2, 80),
  sortOrder: whole('a sort order', 0, 1000),
  minBatch: whole('a minimum batch', 1, 10_000),
  keywords: z.array(z.string().trim().toLowerCase().min(2).max(40)).max(30),
  active: z.boolean().default(true),
});
export const interveneSchema = z.object({
  reallocations: z.array(z.object({
    fromAllocationId: id.nullish(),
    toBusinessId: id,
    quantity: whole('a quantity', 1, 50_000),
  })).min(1, 'Choose a bakery').max(8),
  reason: reasonSchema,
});
export const levelSchema = z.object({ level: z.enum(keysOf(LEVELS)), reason: reasonSchema });
export const reportActionSchema = z.object({ action: z.enum(['dismiss', 'restrict', 'remove']), reason: reasonSchema });
export const decisionSchema = z.object({
  outcome: z.enum(keysOf(DISPUTE_OUTCOMES)),
  refundAmount: z.coerce.number().int().min(0).default(0),
  reason: reasonSchema,
}).refine((value) => value.outcome !== 'partial_refund' || value.refundAmount > 0, { path: ['refundAmount'], message: 'Enter the refund amount' });
export const announcementSchema = z.object({
  audience: z.enum(keysOf(AUDIENCES)),
  headline: required('A headline', 4),
  body: required('A message', 10, 1000),
  send: z.boolean(),
});

// Lists
export const pageSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.uuid().optional(),
});
const list = z.union([z.string(), z.array(z.string())]).transform((value) => (Array.isArray(value) ? value : value.split(',')).filter(Boolean));
export const businessQuerySchema = pageSchema.extend({
  q: z.string().trim().max(100).optional(),
  category: list.optional(),
  wilaya: z.coerce.number().int().min(1).max(58).optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  level: list.optional(),
  available: z.stringbool().optional(),
  maxPrice: z.coerce.number().int().min(0).optional(),
  sort: z.enum(['relevance', 'rating', 'reviews', 'newest']).default('relevance'),
});
