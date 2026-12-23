import type { Level, OfferResponse, OrderStage, ProductionStatus, SampleStatus } from './labels';

interface AllocationState {
  quantity: number;
  response: OfferResponse;
  productionStatus: ProductionStatus;
  sampleStatus: SampleStatus | null;
}

export const isActive = (allocation: { response: OfferResponse }) =>
  allocation.response === 'pending' || allocation.response === 'accepted';

/** An order has no status of its own to edit: its stage always follows from its bakeries. */
export function deriveStage(quantity: number, allocations: AllocationState[]): Exclude<OrderStage, 'cancelled'> {
  const active = allocations.filter(isActive);
  const covered = active.reduce((sum, a) => sum + a.quantity, 0);
  if (covered < quantity) return 'matching';
  if (active.some((a) => a.response === 'pending')) return 'awaiting_bakeries';
  if (active.every((a) => a.productionStatus === 'delivered')) return 'completed';
  if (active.every((a) => a.productionStatus === 'ready_for_delivery' || a.productionStatus === 'delivered')) return 'delivery';
  if (active.every((a) => a.sampleStatus === 'approved')) return 'production';
  if (active.some((a) => a.sampleStatus === null)) return 'sampling';
  return 'approval';
}

const STATUS_ORDER: ProductionStatus[] = ['not_started', 'in_progress', 'completed', 'ready_for_delivery', 'delivered'];
const STATUS_PROGRESS: Record<ProductionStatus, number> = {
  not_started: 0, in_progress: 50, completed: 85, ready_for_delivery: 95, delivered: 100,
};

/** Share of the order that is done, weighted by each bakery's quantity. */
export function orderProgress(allocations: Pick<AllocationState, 'quantity' | 'response' | 'productionStatus'>[]) {
  const active = allocations.filter(isActive);
  const total = active.reduce((sum, a) => sum + a.quantity, 0);
  if (!total) return 0;
  return Math.round(active.reduce((sum, a) => sum + a.quantity * STATUS_PROGRESS[a.productionStatus], 0) / total);
}

/** One step forward, or one step back to correct a mistaken tap. "Delivered" is final. */
export function canMoveTo(from: ProductionStatus, to: ProductionStatus) {
  if (from === 'delivered') return false;
  return Math.abs(STATUS_ORDER.indexOf(to) - STATUS_ORDER.indexOf(from)) === 1;
}
export const statusIndex = (status: ProductionStatus) => STATUS_ORDER.indexOf(status);

/** Splits an amount by quantity so that the parts always add up exactly. */
export function splitAmount(total: number, quantities: number[]) {
  const sum = quantities.reduce((a, b) => a + b, 0);
  const parts = quantities.map((q) => Math.floor((total * q) / sum));
  parts[parts.length - 1]! += total - parts.reduce((a, b) => a + b, 0);
  return parts;
}

export const LEVEL_RULES: Record<Exclude<Level, 'emerging'>, { rating: number; orders: number; punctuality: number }> = {
  trusted: { rating: 4.5, orders: 10, punctuality: 80 },
  premium: { rating: 4.8, orders: 30, punctuality: 90 },
};

export const reputationScore = (b: { ratingAvg: number; completionRate: number; punctualityRate: number; reliabilityRate: number }) =>
  Math.round((b.ratingAvg / 5) * 35 + b.completionRate * 0.2 + b.punctualityRate * 0.3 + b.reliabilityRate * 0.15);
