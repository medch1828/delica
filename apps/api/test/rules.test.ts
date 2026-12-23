import { describe, expect, it } from 'vitest';
import {
  adviseCustomer, answerBaker, canMoveTo, deriveStage, detectCategory, matchBakeries, normalizePhone, orderProgress, orderSchema, splitAmount, type MatchBakery,
} from '@delica/shared';
import { orderBody } from './helpers';

const bakery = (id: string, available: number, changes: Partial<MatchBakery> = {}): MatchBakery => ({
  id, available, lat: 36.75, lng: 3.06, level: 'trusted', ratingAvg: 4.7, punctualityRate: 95, weeklyCapacity: 600, minOrder: 10, leadDays: 2, specialization: 'exact', delivers: true, ...changes,
});
const request = { quantity: 500, minBatch: 50, daysLeft: 10, lat: 36.75, lng: 3.06, specialty: 'Baklawa' };
const share = (changes: object = {}) => ({ quantity: 100, response: 'accepted' as const, productionStatus: 'not_started' as const, sampleStatus: null, ...changes });

describe('matching', () => {
  it('gives the whole order to one bakery when it has room', () => {
    const result = matchBakeries(request, [bakery('a', 500), bakery('b', 200)]);
    expect(result.candidates.filter((c) => c.validation === 'selected')).toMatchObject([{ id: 'a', proposedQty: 500 }]);
  });
  it('splits exactly, within capacity and above the smallest batch', () => {
    for (const capacities of [[220, 180, 130], [451, 51, 60], [170, 170, 170], [60, 499, 90, 80]]) {
      const bakeries = capacities.map((c, i) => bakery(String(i), c));
      const { outcome, candidates } = matchBakeries(request, bakeries);
      const selected = candidates.filter((c) => c.validation === 'selected');
      expect(outcome).toBe('proposed');
      expect(selected.reduce((sum, c) => sum + c.proposedQty, 0)).toBe(500);
      for (const c of selected) {
        expect(c.proposedQty).toBeGreaterThanOrEqual(50);
        expect(c.proposedQty).toBeLessThanOrEqual(bakeries[Number(c.id)]!.available);
      }
    }
  });
  it('reports a conflict instead of promising too much', () => {
    expect(matchBakeries(request, [bakery('a', 200), bakery('b', 100)])).toMatchObject({ outcome: 'conflict' });
    expect(matchBakeries(request, [])).toEqual({ outcome: 'conflict', candidates: [] });
  });
  it('explains why a bakery cannot help', () => {
    const { candidates } = matchBakeries(request, [bakery('far', 900, { delivers: false }), bakery('slow', 900, { leadDays: 20 }), bakery('ok', 900)]);
    expect(candidates.find((c) => c.id === 'far')).toMatchObject({ validation: 'flagged', reason: 'Does not deliver to this wilaya' });
    expect(candidates.find((c) => c.id === 'slow')).toMatchObject({ validation: 'flagged' });
  });
  it('asks the chosen bakery first', () => {
    const { candidates } = matchBakeries({ ...request, preferredId: 'b' }, [bakery('a', 900, { ratingAvg: 5 }), bakery('b', 900, { ratingAvg: 4 })]);
    expect(candidates.find((c) => c.validation === 'selected')?.id).toBe('b');
  });
});

describe('order rules', () => {
  it('derives the stage from the bakeries', () => {
    expect(deriveStage(100, [])).toBe('matching');
    expect(deriveStage(200, [share(), share({ response: 'declined' })])).toBe('matching');
    expect(deriveStage(200, [share(), share({ response: 'pending' })])).toBe('awaiting_bakeries');
    expect(deriveStage(200, [share(), share({ sampleStatus: 'approved' })])).toBe('sampling');
    expect(deriveStage(200, [share({ sampleStatus: 'awaiting_review' }), share({ sampleStatus: 'approved' })])).toBe('approval');
    expect(deriveStage(100, [share({ sampleStatus: 'approved' })])).toBe('production');
    expect(deriveStage(200, [share({ productionStatus: 'ready_for_delivery' }), share({ productionStatus: 'delivered' })])).toBe('delivery');
    expect(deriveStage(100, [share({ productionStatus: 'delivered' })])).toBe('completed');
  });
  it('moves production one step at a time', () => {
    expect(canMoveTo('not_started', 'in_progress')).toBe(true);
    expect(canMoveTo('completed', 'in_progress')).toBe(true);
    expect(canMoveTo('not_started', 'completed')).toBe(false);
    expect(canMoveTo('delivered', 'ready_for_delivery')).toBe(false);
  });
  it('splits money without losing a dinar', () => {
    expect(splitAmount(100_001, [220, 160, 120]).reduce((a, b) => a + b, 0)).toBe(100_001);
  });
  it('weights progress by quantity', () => {
    expect(orderProgress([share({ quantity: 300, productionStatus: 'delivered' }), share({ quantity: 100 })])).toBe(75);
  });
});

describe('text rules', () => {
  const categories = [{ id: 'cakes', keywords: ['cake'], active: true }, { id: 'cupcakes', keywords: ['cupcake'], active: true }, { id: 'gateau', keywords: ['gâteau'], active: true }];
  it('recognises the pastry, with or without accents', () => {
    expect(detectCategory('500 Event Cupcakes', categories)?.id).toBe('cupcakes');
    expect(detectCategory('un gateau pour 40 personnes', categories)?.id).toBe('gateau');
    expect(detectCategory('something else', categories)).toBeNull();
  });
  it('accepts the usual ways to write a phone number', () => {
    for (const value of ['0550 12 34 56', '+213 550 12 34 56', '00213550123456', '550-12-34-56']) expect(normalizePhone(value)).toBe('+213550123456');
    for (const value of ['0212345678', '055012345', 'hello']) expect(normalizePhone(value)).toBeNull();
  });
  it('validates an order', () => {
    expect(orderSchema.safeParse(orderBody()).success).toBe(true);
    expect(orderSchema.safeParse(orderBody({ deadlineAt: new Date().toISOString() })).success).toBe(false);
    expect(orderSchema.safeParse(orderBody({ budgetMax: 10_000 })).success).toBe(false);
    expect(orderSchema.safeParse(orderBody({ address: '' })).success).toBe(false);
  });
  it('answers from the order itself', () => {
    const order = { item: 'baklawa', quantity: 80, unit: 'pieces', amount: 18_000, deadlineAt: '2026-12-24T09:00:00Z', area: 'Algiers', requirements: '', sampleApproved: false, started: false };
    expect(answerBaker('Ch7al men haba khasni nwajed?', order)).toContain('80 haba baklawa');
    expect(answerBaker('Wa9tach khasni nsellem?', order)).toContain('24 décembre');
    expect(adviseCustomer('We have 250 guests', { item: 'cupcakes', quantity: null, guests: null, requirements: '' })).toMatchObject({ change: { guests: 250, quantity: 500 } });
    expect(adviseCustomer('50 sugar-free please', { item: 'cupcakes', quantity: 500, guests: null, requirements: '' }).change?.requirements).toContain('sugar-free');
  });
});
