import type { Level } from './labels';
import { LEVELS } from './labels';
import { distanceKm } from './wilayas';

export const MATCH_WEIGHTS = { specialization: 0.4, capacity: 0.3, reputation: 0.2, proximity: 0.1 } as const;
const MAX_BAKERIES = 4;
const MAX_CONSIDERED = 8;

export interface MatchBakery {
  id: string;
  lat: number;
  lng: number;
  level: Level;
  ratingAvg: number;
  punctualityRate: number;
  weeklyCapacity: number;
  /** Pieces still free in the week around the deadline. */
  available: number;
  minOrder: number;
  /** Shortest notice this bakery accepts, in days. */
  leadDays: number;
  specialization: 'exact' | 'related';
  delivers: boolean;
}
export interface MatchRequest {
  quantity: number;
  minBatch: number;
  daysLeft: number;
  lat: number;
  lng: number;
  specialty: string;
  preferredId?: string | null;
}
export interface MatchCandidate {
  id: string;
  score: number;
  breakdown: Record<keyof typeof MATCH_WEIGHTS, number>;
  proposedQty: number;
  validation: 'selected' | 'considered' | 'flagged';
  reason: string;
}
export interface MatchResult { outcome: 'proposed' | 'conflict'; candidates: MatchCandidate[] }

/** Ranks the bakeries, then gives the order to one of them, or splits it across as few as possible. */
export function matchBakeries(request: MatchRequest, bakeries: MatchBakery[]): MatchResult {
  const smallestShare = Math.min(request.minBatch, request.quantity);
  const ranked = bakeries
    .map((bakery) => {
      const distance = distanceKm(request, bakery);
      const breakdown = {
        specialization: bakery.specialization === 'exact' ? 1 : 0.6,
        capacity: Math.min(1, bakery.available / request.quantity),
        reputation: (bakery.ratingAvg / 5 + bakery.punctualityRate / 100) / 2,
        proximity: Math.max(0, 1 - distance / 600),
      };
      const score = (Object.keys(MATCH_WEIGHTS) as (keyof typeof MATCH_WEIGHTS)[])
        .reduce((sum, key) => sum + MATCH_WEIGHTS[key] * breakdown[key], 0);
      const problem = !bakery.delivers ? 'Does not deliver to this wilaya'
        : bakery.available < smallestShare ? `Over capacity: ${bakery.available} free this week`
        : request.quantity < bakery.minOrder ? `Below its minimum order of ${bakery.minOrder}`
        : request.daysLeft < bakery.leadDays ? `Needs ${bakery.leadDays} days' notice`
        : null;
      return { bakery, breakdown, distance, score: Math.round(score * 1000) / 1000, problem };
    })
    .sort((a, b) =>
      Number(b.bakery.id === request.preferredId) - Number(a.bakery.id === request.preferredId) || b.score - a.score);

  const usable = ranked.filter((r) => !r.problem);
  const preferred = usable.find((r) => r.bakery.id === request.preferredId);
  const single = preferred && preferred.bakery.available >= request.quantity
    ? preferred
    : !preferred && usable.find((r) => r.bakery.available >= request.quantity);
  const shares = new Map<string, number>();
  if (single) {
    shares.set(single.bakery.id, request.quantity);
  } else {
    // Best scores first; if those are too small together, the largest bakeries.
    const bySize = [...usable].sort((a, b) => b.bakery.available - a.bakery.available);
    search: for (const pool of [usable, bySize]) {
      for (let count = 2; count <= Math.min(MAX_BAKERIES, pool.length); count++) {
        const split = splitQuantity(request.quantity, smallestShare, pool.slice(0, count).map((r) => r.bakery));
        if (!split) continue;
        split.forEach((quantity, index) => shares.set(pool[index]!.bakery.id, quantity));
        break search;
      }
    }
  }

  return {
    outcome: shares.size ? 'proposed' : 'conflict',
    candidates: ranked.slice(0, MAX_CONSIDERED).map(({ bakery, breakdown, distance, score, problem }) => ({
      id: bakery.id,
      score,
      breakdown,
      proposedQty: shares.get(bakery.id) ?? 0,
      validation: shares.has(bakery.id) ? 'selected' : problem ? 'flagged' : 'considered',
      reason: problem ?? describe(bakery, request.specialty, distance),
    })),
  };
}

/** Shares proportional to free capacity. Returns null when the bakeries cannot cover the order. */
function splitQuantity(quantity: number, smallestShare: number, bakeries: MatchBakery[]) {
  const capacity = bakeries.reduce((sum, b) => sum + b.available, 0);
  if (capacity < quantity || smallestShare * bakeries.length > quantity) return null;
  const shares = bakeries.map((b) => Math.max(smallestShare, Math.floor((quantity * b.available) / capacity)));
  let rest = quantity - shares.reduce((a, b) => a + b, 0);
  while (rest !== 0) {
    let moved = false;
    for (let i = 0; i < shares.length && rest !== 0; i++) {
      const room = rest > 0 ? bakeries[i]!.available - shares[i]! : shares[i]! - smallestShare;
      const step = Math.min(room, Math.abs(rest), Math.max(1, Math.floor(Math.abs(rest) / shares.length)));
      if (step <= 0) continue;
      shares[i]! += Math.sign(rest) * step;
      rest -= Math.sign(rest) * step;
      moved = true;
    }
    if (!moved) return null;
  }
  return shares;
}

function describe(bakery: MatchBakery, specialty: string, distance: number) {
  const skill = bakery.specialization === 'exact' ? `Specializes in ${specialty.toLowerCase()}` : `Bakes similar products to ${specialty.toLowerCase()}`;
  const record = bakery.ratingAvg > 0
    ? `${LEVELS[bakery.level]} level, ${Math.round(bakery.punctualityRate)}% on time`
    : 'New on Delica';
  return `${skill}. ${record}, ${distance < 15 ? 'in the same area' : `${Math.round(distance)} km away`}.`;
}

/** Finds the category whose keywords best match the text. Longer keywords win. */
export function detectCategory<T extends { keywords: string[]; active: boolean }>(item: string, categories: T[]): T | null {
  const plain = (value: string) => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const words = plain(item);
  let best: T | null = null;
  let bestScore = 0;
  for (const category of categories) {
    if (!category.active) continue;
    const score = category.keywords.filter((k) => words.includes(plain(k))).reduce((sum, k) => sum + k.length, 0);
    if (score > bestScore) [best, bestScore] = [category, score];
  }
  return best;
}
