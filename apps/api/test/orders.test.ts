import { describe, expect, it } from 'vitest';
import { deriveStage } from '@delica/shared';
import { sweep } from '../src/jobs';
import { baker, customer, db, inDays, orderBody } from './helpers';

const placeOrder = async (changes: object = {}) => {
  const client = await customer();
  const { status, body } = await client.post('/orders', orderBody(changes));
  expect(status).toBe(201);
  const load = async () => (await client.get(`/orders/${body.id}`)).body;
  return { client, id: body.id as string, load };
};

describe('from request to review', () => {
  it('follows one order through every stage', async () => {
    const { client, id, load } = await placeOrder({ item: 'Engagement baklawa', quantity: 700, budgetMax: 175_000, deadlineAt: inDays(80) });
    let order = await load();
    expect(order.stage).toBe('awaiting_bakeries');
    expect(order.category).toBe('Baklawa');
    expect(order.allocations.length).toBeGreaterThan(1);
    expect(order.allocations.reduce((sum: number, a: { quantity: number }) => sum + a.quantity, 0)).toBe(700);
    expect(order.allocations.reduce((sum: number, a: { amount: number }) => sum + a.amount, 0)).toBe(175_000);

    const shares = order.allocations as { id: string; business: { name: string } }[];
    const kitchens = await Promise.all(shares.map(async (s) => ({ id: s.id, api: await baker(s.business.name) })));
    for (const { id: share, api } of kitchens) {
      const offers = (await api.get('/baker/opportunities')).body;
      expect(offers.some((o: { id: string }) => o.id === share)).toBe(true);
      expect((await api.get(`/baker/orders/${share}`)).body).toMatchObject({ customer: 'Amira B.', address: null, phone: null });
      expect((await api.post(`/baker/orders/${share}/accept`)).body).toMatchObject({ response: 'accepted', address: '14 Rue Didouche Mourad' });
      expect((await api.post(`/baker/orders/${share}/accept`)).body.code).toBe('ALREADY_ANSWERED');
    }
    expect((await load()).stage).toBe('sampling');

    const [first, ...rest] = kitchens;
    const start = (api: typeof first, version: number) => api!.api.post(`/baker/orders/${api!.id}/status`, { status: 'in_progress', version });
    const version = (await first!.api.get(`/baker/orders/${first!.id}`)).body.version;
    expect((await start(first, version)).body.code).toBe('SAMPLE_NOT_APPROVED');

    const media = await first!.api.upload();
    expect(media.status).toBe(201);
    let sample = (await first!.api.post(`/baker/orders/${first!.id}/samples`, { mediaId: media.body.id })).body.samples[0];
    expect((await client.post(`/samples/${sample.id}/decision`, { decision: 'request_changes', note: '' })).status).toBe(400);
    expect((await client.post(`/samples/${sample.id}/decision`, { decision: 'request_changes', note: 'A little smaller, please' })).status).toBe(200);
    expect((await client.post(`/samples/${sample.id}/decision`, { decision: 'approve' })).body.code).toBe('ALREADY_DECIDED');
    sample = (await first!.api.post(`/baker/orders/${first!.id}/samples`, { mediaId: media.body.id })).body.samples[0];
    expect(sample.revision).toBe(2);
    await client.post(`/samples/${sample.id}/decision`, { decision: 'approve' });

    // This baker can start now, even though the others have not sent a sample yet.
    expect((await start(first, version)).body.productionStatus).toBe('in_progress');
    expect((await start(first, version)).body.code).toBe('VERSION_CONFLICT');
    expect((await client.post(`/orders/${id}/cancel`)).body.code).toBe('INVALID_TRANSITION');

    for (const kitchen of rest) {
      const file = await kitchen.api.upload();
      const sent = (await kitchen.api.post(`/baker/orders/${kitchen.id}/samples`, { mediaId: file.body.id })).body.samples[0];
      await client.post(`/samples/${sent.id}/decision`, { decision: 'approve' });
      await start(kitchen, (await kitchen.api.get(`/baker/orders/${kitchen.id}`)).body.version);
    }
    expect((await load()).stage).toBe('production');
    for (const { id: share, api } of kitchens) {
      for (const status of ['completed', 'ready_for_delivery']) {
        const current = (await api.get(`/baker/orders/${share}`)).body.version;
        expect((await api.post(`/baker/orders/${share}/status`, { status, version: current })).status).toBe(200);
      }
    }
    expect(await load()).toMatchObject({ stage: 'delivery', progress: 95 });
    const review = { allocationId: first!.id, rating: 5, body: 'Fresh, elegant and on time.' };
    expect((await client.post('/reviews', review)).status).toBe(409);
    for (const { id: share } of kitchens) expect((await client.post(`/allocations/${share}/received`)).status).toBe(200);
    order = await load();
    expect(order).toMatchObject({ stage: 'completed', progress: 100, reviewsDue: kitchens.length });

    const before = await db.business.findFirstOrThrow({ where: { name: shares[0]!.business.name } });
    expect((await client.post('/reviews', review)).status).toBe(201);
    expect((await client.post('/reviews', review)).body.code).toBe('ALREADY_REVIEWED');
    expect((await db.business.findUniqueOrThrow({ where: { id: before.id } })).ratingCount).toBe(before.ratingCount + 1);
  });

  it('finds another bakery when one declines or does not answer', async () => {
    const { load } = await placeOrder({ deadlineAt: inDays(100) });
    const [offer] = (await load()).allocations;
    const api = await baker(offer.business.name);
    expect((await api.post(`/baker/orders/${offer.id}/decline`, { reason: 'I am fully booked' })).status).toBe(200);
    let order = await load();
    expect(order.stage).toBe('awaiting_bakeries');
    const second = order.allocations.find((a: { response: string }) => a.response === 'pending');
    expect(second.business.name).not.toBe(offer.business.name);
    expect(second.amount).toBe(offer.amount);

    await db.allocation.update({ where: { id: second.id }, data: { respondBy: new Date(Date.now() - 1000) } });
    await sweep();
    order = await load();
    expect(order.allocations.find((a: { id: string }) => a.id === second.id).response).toBe('expired');
    expect(new Set(order.allocations.map((a: { business: { id: string } }) => a.business.id)).size).toBe(order.allocations.length);
  });

  it('does not oversell a bakery when two orders arrive at the same moment', async () => {
    const client = await customer();
    const body = orderBody({ quantity: 900, budgetMax: 300_000, deadlineAt: inDays(140) });
    await Promise.all([client.post('/orders', body), client.post('/orders', body), client.post('/orders', body)]);
    const booked = await db.allocation.groupBy({
      by: ['businessId'], where: { response: 'pending', deadlineAt: { gte: new Date(Date.now() + 130 * 86_400_000), lte: new Date(Date.now() + 150 * 86_400_000) } }, _sum: { quantity: true },
    });
    for (const row of booked) {
      const { weeklyCapacity } = await db.business.findUniqueOrThrow({ where: { id: row.businessId } });
      expect(row._sum.quantity).toBeLessThanOrEqual(weeklyCapacity);
    }
  });

  it('flags an order nobody can bake', async () => {
    const { load } = await placeOrder({ quantity: 20_000, budgetMax: 4_000_000, deadlineAt: inDays(90) });
    expect(await load()).toMatchObject({ stage: 'matching', flag: 'capacity_alert', missing: 20_000, allocations: [] });
  });

  it('creates one order when the same request is sent twice', async () => {
    const client = await customer();
    const key = { 'idempotency-key': 'the-same-key-twice' };
    const body = orderBody({ deadlineAt: inDays(120) });
    const first = await client.post('/orders', body, key);
    const again = await client.post('/orders', body, key);
    expect(again).toEqual(first);
  });

  it('cancels before baking starts and tells the bakery', async () => {
    const { client, id, load } = await placeOrder({ deadlineAt: inDays(110) });
    const [offer] = (await load()).allocations;
    expect((await client.post(`/orders/${id}/cancel`, { reason: 'Changed plans' })).body.stage).toBe('cancelled');
    const api = await baker(offer.business.name);
    expect((await api.post(`/baker/orders/${offer.id}/accept`)).body.code).toBe('ORDER_CANCELLED');
  });
});

describe('privacy', () => {
  it('hides orders from other customers and other bakeries', async () => {
    const { id, load } = await placeOrder({ deadlineAt: inDays(130) });
    const [offer] = (await load()).allocations;
    expect((await (await customer('salma')).get(`/orders/${id}`)).status).toBe(404);
    const other = await baker(offer.business.name === 'Koujina Douce' ? 'Atelier Yasmina' : 'Koujina Douce');
    expect((await other.get(`/baker/orders/${offer.id}`)).status).toBe(404);
    expect((await other.post(`/baker/orders/${offer.id}/accept`)).status).toBe(404);
  });
  it('shows private documents only to their owner and to admins', async () => {
    const { documentId } = await db.business.findFirstOrThrow({ where: { name: 'Atelier Yasmina' } });
    expect((await (await baker('Atelier Yasmina')).get(`/files/${documentId}`)).status).toBe(200);
    expect((await (await customer()).get(`/files/${documentId}`)).status).toBe(404);
  });
  it('checks what a file really is', async () => {
    const client = await customer();
    expect((await client.upload('photo.png', false, Buffer.from('<script>alert(1)</script>'))).body.code).toBe('UNSUPPORTED_FILE');
    const other = await (await customer('salma')).upload();
    expect((await client.post('/orders', orderBody({ attachmentIds: [other.body.id] }))).status).toBe(400);
  });
});

it('has sample data that follows the same rules', async () => {
  const orders = await db.order.findMany({ where: { number: { lt: 5001 }, stage: { not: 'cancelled' } }, include: { allocations: { include: { samples: { orderBy: { revision: 'desc' }, take: 1 } } } } });
  for (const o of orders) expect([o.number, deriveStage(o.quantity, o.allocations.map((a) => ({ ...a, sampleStatus: a.samples[0]?.status ?? null })))]).toEqual([o.number, o.stage]);
});
