/** Shapes returned by the API. The server is type-checked against these, and the website reads them. */
import type { Settings } from './schemas';
import type {
  Audience, Availability, DisputeOutcome, DisputeStatus, Level, OfferResponse, OrderStage, ProductionStatus, Role, SampleStatus,
} from './labels';

export interface Page<T> { data: T[]; nextCursor: string | null; total: number }
export interface Problem { type: string; title: string; status: number; code: string; detail: string; errors?: { field: string; message: string }[] }

export interface Me {
  id: string; code: string; role: Role; status: 'active' | 'flagged' | 'suspended';
  fullName: string; email: string | null; phone: string | null; wilayaCode: number | null; address: string | null;
  settings: Settings; unread: number; createdAt: string;
  business: null | {
    id: string; slug: string; name: string; status: 'pending' | 'approved' | 'rejected' | 'suspended'; statusReason: string | null;
    onboardingStep: number; avatarUrl: string | null; level: Level; ratingAvg: number; area: string; wilaya: string;
  };
}
export type LoginResult = { mfa: false; user: Me } | { mfa: true; challengeId: string; devCode?: string };

export interface CategoryView {
  id: string; parentId: string | null; slug: string; name: string; description: string; imageUrl: string | null;
  sortOrder: number; minBatch: number; keywords: string[]; active: boolean; businesses: number; children: CategoryView[];
}
export interface BusinessCard {
  id: string; slug: string; name: string; area: string; wilaya: string; level: Level; availability: Availability;
  ratingAvg: number; ratingCount: number; avatarUrl: string | null; coverUrl: string | null; specialties: string[]; photos: string[];
}
export interface ProductView {
  id: string; name: string; description: string; price: number; unit: 'from' | 'kg' | 'piece'; minQuantity: number; imageUrl: string | null;
}
export interface PostView { id: string; title: string; mediaUrl: string; mediaType: 'photo' | 'video' | 'document'; category: string | null; createdAt: string }
export interface ReviewView {
  id: string; code: string; rating: number; body: string; occasion: string; photos: string[]; createdAt: string;
  customer: string; reply: string | null; business: { name: string; slug: string }; orderId: string | null; visibility: 'public' | 'restricted' | 'removed';
}
export interface BusinessProfile extends BusinessCard {
  about: string; weeklyCapacity: number; minOrder: number; leadDaysMin: number; leadDaysMax: number; deliveryInfo: string;
  products: ProductView[]; portfolio: PostView[]; moments: ReviewView[];
}
export interface HomeData {
  categories: CategoryView[]; featured: BusinessCard[]; recommended: BusinessCard[];
  products: (ProductView & { business: { slug: string; name: string } })[]; wilayas: number;
}

export interface SampleView {
  id: string; revision: number; title: string; mediaUrl: string; mediaType: 'photo' | 'video' | 'document'; caption: string;
  status: SampleStatus; customerNote: string | null; reviewedAt: string | null; createdAt: string;
}
export interface AllocationView {
  id: string; quantity: number; amount: number; reason: string; response: OfferResponse; declineReason: string | null; respondBy: string;
  productionStatus: ProductionStatus; deadlineAt: string; updatedAt: string; note: string; version: number; replacedBy: string | null;
  business: { id: string; slug: string; name: string; avatarUrl: string | null; wilaya: string; ratingAvg: number; ratingCount: number };
  samples: SampleView[]; reviewId: string | null;
}
export interface CandidateView {
  id: string; businessId: string; name: string; slug: string; wilaya: string; level: Level; ratingAvg: number; capacity: number; available: number; score: number;
  proposedQty: number; validation: 'selected' | 'considered' | 'flagged'; reason: string;
}
export interface OrderSummary {
  id: string; code: string; item: string; quantity: number; unit: string; stage: OrderStage; flag: 'none' | 'capacity_alert';
  total: number; deadlineAt: string; createdAt: string; fulfilment: 'delivery' | 'pickup'; wilaya: string; progress: number;
  bakeries: string[]; samplesPending: number; reviewsDue: number; customer: string;
}
export interface OrderDetail extends OrderSummary {
  category: string; guests: number | null; sizeWeight: string; flavors: string; fillings: string; colors: string; decorations: string;
  requirements: string; budgetMin: number; budgetMax: number; address: string; instructions: string; cancelReason: string | null;
  attachments: { id: string; url: string; name: string; type: 'photo' | 'video' | 'document' }[];
  allocations: AllocationView[]; missing: number; backups: CandidateView[]; disputes: DisputeSummary[];
}

export interface AccountSummary { all: number; active: number; samples: number; tracking: number; completed: number; reviewsDue: number; reviews: number; moments: number }

export interface DisputeSummary {
  id: string; code: string; title: string; status: DisputeStatus; orderId: string; orderCode: string; customer: string; business: string; wilaya: string;
  claimedAmount: number; slaDueAt: string; createdAt: string; outcome: DisputeOutcome | null; refundAmount: number | null;
}
export interface DisputeDetail extends DisputeSummary {
  decisionReason: string | null; allocationAmount: number;
  messages: { id: string; body: string; createdAt: string; sender: string; role: 'customer' | 'owner' | 'admin'; mine: boolean }[];
}

export interface Opportunity {
  id: string; code: string; item: string; quantity: number; unit: string; amount: number; deadlineAt: string; respondBy: string;
  area: string; imageUrl: string | null; bestMatch: boolean; version: number;
}
export interface BakerOrder extends Omit<Opportunity, 'bestMatch'> {
  /** Address and phone are shown once the order is accepted. */
  address: string | null; phone: string | null; fulfilment: 'delivery' | 'pickup'; orderId: string;
  customer: string; response: OfferResponse; productionStatus: ProductionStatus; samples: SampleView[]; canStart: boolean;
  sizeWeight: string; flavors: string; fillings: string; colors: string; decorations: string; requirements: string; instructions: string;
  attachments: { id: string; url: string; name: string; type: 'photo' | 'video' | 'document' }[];
}
export interface BakerDashboard { opportunities: number; active: number; completed: number; monthEarnings: number; monthChange: number | null }
export interface OwnerBusiness extends BusinessProfile {
  wilayaCode: number; categoryIds: string[]; registrationNo: string | null; hasDocument: boolean; deliveryWilayas: number[];
  status: 'pending' | 'approved' | 'rejected' | 'suspended'; onboardingStep: number;
}
export interface Earnings {
  month: string; total: number; orders: number; change: number | null; trend: { label: string; amount: number }[];
  scores: { rating: number; completion: number; punctuality: number; reliability: number; satisfaction: number | null };
}
export interface Reputation { level: Level; score: number; next: Level | null; criteria: { label: string; current: string; done: boolean }[] }
export interface Insights { reviews: number; summary: string; aspects: { label: string; positive: number; mentions: number }[] }
export interface NotificationView { id: string; type: string; title: string; body: string; link: string | null; read: boolean; createdAt: string }
export interface MediaView { id: string; url: string; name: string; type: 'photo' | 'video' | 'document' }

// Admin
export interface AdminCounts {
  pendingBusinesses: number; matching: number; reports: number; disputes: number;
  businesses: Partial<Record<AdminBusiness['status'], number>>; reportTargets: Partial<Record<AdminReport['target'], number>>;
}
export interface AuditView {
  id: string; action: string; target: string; targetType: string; admin: string; reason: string; createdAt: string;
}
export interface AdminOverview {
  customers: number; customersChange: number | null; owners: number; activeBusinesses: number; acceptingShare: number;
  pending: number; pendingDocs: number;
  activity: { id: string; event: string; entity: string; wilaya: string; status: string; tone: 'success' | 'warning' | 'danger'; at: string }[];
}
export interface AdminBusiness {
  id: string; code: string; name: string; slug: string; owner: string; phone: string | null; email: string | null; wilaya: string; area: string;
  weeklyCapacity: number; available: number; status: 'pending' | 'approved' | 'rejected' | 'suspended'; level: Level; registrationNo: string | null;
  documentUrl: string | null; docsVerified: boolean; delivery: string[]; specialties: string[]; portfolio: number; ratingAvg: number; ratingCount: number;
  onboarded: boolean; updatedAt: string; score: number; completionRate: number; punctualityRate: number; reliabilityRate: number; completedOrders: number;
}
export interface AdminCustomer {
  id: string; code: string; name: string; phone: string | null; email: string | null; wilaya: string; address: string | null;
  status: 'active' | 'flagged' | 'suspended'; orders: number; completed: number; spend: number; disputes: number; openDisputes: number; joinedAt: string;
  recent: { id: string; code: string; item: string; stage: OrderStage; bakeries: string[] }[];
}
export interface AdminMatchingRun {
  id: string; orderId: string; orderCode: string; item: string; quantity: number; unit: string; wilaya: string; category: string; replacement: boolean;
  outcome: 'proposed' | 'conflict'; needsAction: boolean; weights: Record<string, number>; createdAt: string; candidates: CandidateView[];
}
export interface LevelChangeView { id: string; business: string; from: Level; to: Level; admin: string; reason: string; createdAt: string }
export interface AdminReport {
  id: string; target: 'review' | 'moment' | 'portfolio_photo'; reason: string; details: string; reporter: string; createdAt: string;
  review: ReviewView | null; post: (PostView & { business: string }) | null; orderCode: string | null; author: string;
}
export interface AnnouncementView {
  id: string; audience: Audience; headline: string; body: string; status: 'draft' | 'sent'; sentAt: string | null; recipients: number; readRate: number | null; createdAt: string;
}
export interface Analytics {
  gmv: number; gmvChange: number | null; splitSize: number | null; splitBakeries: number | null; repeatRate: number | null;
  wilayas: { name: string; code: number; orders: number; share: number }[]; categories: { name: string; share: number }[];
}
