/** Every status used by the API, with the label shown to people. */
export const LEVELS = { emerging: 'Emerging', trusted: 'Trusted', premium: 'Premium' } as const;
export const AVAILABILITY = { available: 'Available', limited: 'Limited slots', paused: 'Not taking orders' } as const;
export const ORDER_STAGES = {
  matching: 'Finding bakeries',
  awaiting_bakeries: 'Awaiting bakeries',
  sampling: 'Preparing samples',
  approval: 'Samples to review',
  production: 'In production',
  delivery: 'Out for delivery',
  completed: 'Completed',
  cancelled: 'Cancelled',
} as const;
export const OFFER_RESPONSES = {
  pending: 'Pending',
  accepted: 'Accepted',
  declined: 'Declined',
  expired: 'No answer',
  replaced: 'Reassigned',
} as const;
export const PRODUCTION_STATUSES = {
  not_started: 'Not Started',
  in_progress: 'In Progress',
  completed: 'Completed',
  ready_for_delivery: 'Ready for Delivery',
  delivered: 'Delivered',
} as const;
export const SAMPLE_STATUSES = {
  awaiting_review: 'Awaiting Review',
  approved: 'Approved',
  needs_modification: 'Needs Modification',
  rejected: 'Rejected',
} as const;
export const DISPUTE_STATUSES = {
  open: 'Open',
  under_review: 'Under Review',
  escalated: 'Escalated',
  resolved: 'Resolved',
} as const;
export const DISPUTE_OUTCOMES = {
  no_action: 'No action needed',
  partial_refund: 'Partial refund to customer',
  full_refund: 'Full refund to customer',
  redelivery: 'Bakery sends the missing items',
} as const;
export const REPORT_REASONS = [
  'Off-platform contact',
  'Offensive or defamatory',
  'Not a real photo of the order',
  'Spam or advertising',
  'Something else',
] as const;
export const DECLINE_REASONS = [
  'I am fully booked',
  'The deadline is too close',
  'I do not make this product',
  'The price is too low',
  'Another reason',
] as const;
export const AUDIENCES = {
  all_owners: 'All business owners',
  all_customers: 'All customers',
  all_users: 'All users',
} as const;
export const UNITS = { pieces: 'pieces', boxes: 'boxes', kg: 'kg', cakes: 'cakes' } as const;

export type Level = keyof typeof LEVELS;
export type Availability = keyof typeof AVAILABILITY;
export type OrderStage = keyof typeof ORDER_STAGES;
export type OfferResponse = keyof typeof OFFER_RESPONSES;
export type ProductionStatus = keyof typeof PRODUCTION_STATUSES;
export type SampleStatus = keyof typeof SAMPLE_STATUSES;
export type DisputeStatus = keyof typeof DISPUTE_STATUSES;
export type DisputeOutcome = keyof typeof DISPUTE_OUTCOMES;
export type Audience = keyof typeof AUDIENCES;
export type Unit = keyof typeof UNITS;
export type Role = 'customer' | 'owner' | 'admin' | 'lead_admin';

/** Delica has three apps. Each one has its own address and its own sign-in, for one kind of account. */
export const APPS = { marketplace: 'the Delica marketplace', kitchen: 'Delica Kitchen', admin: 'the Admin Console' } as const;
export type AppName = keyof typeof APPS;
export const appOfRole = (role: Role): AppName => (role === 'customer' ? 'marketplace' : role === 'owner' ? 'kitchen' : 'admin');

/** Object.keys that keeps the literal key types. */
export const keysOf = <T extends object>(value: T) => Object.keys(value) as [keyof T & string, ...(keyof T & string)[]];
