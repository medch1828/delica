import { describe, expect, it } from 'vitest';
import { Client, admin, baker, customer, db, signIn } from './helpers';

const reason = 'Checked by the test suite.';

describe('every list and page', () => {
  it('loads for the admin', async () => {
    const api = await admin();
    for (const path of ['counts', 'overview', 'businesses', 'businesses?status=pending&q=makrout', 'customers?wilaya=16&status=active', 'categories', 'orders?stage=production', 'orders?q=ALG-4821',
      'matching?alert=true', 'reputation', 'level-changes', 'reports?target=moment', 'disputes?status=escalated', 'announcements', 'analytics', 'audit?type=business&from=2020-01-01', 'admins']) {
      const { status, body } = await api.get(`/admin/${path}`);
      expect([path, status]).toEqual([path, 200]);
      if ('data' in body) expect([path, body.data.length > 0, body.total >= body.data.length]).toEqual([path, true, true]);
    }
  });
  it('loads for the baker, the customer and visitors', async () => {
    const [b, c] = await Promise.all([baker('Dar El Halwa Fatima'), customer()]);
    for (const path of ['business', 'dashboard', 'opportunities', 'orders', 'orders?filter=completed', 'portfolio', 'reviews', 'insights', 'earnings', 'reputation']) expect([path, (await b.get(`/baker/${path}`)).status]).toEqual([path, 200]);
    for (const path of ['account/summary', 'orders?filter=samples', 'me/reviews?photos=true', 'notifications', 'disputes']) expect([path, (await c.get(`/${path}`)).status]).toEqual([path, 200]);
    for (const path of ['home', 'categories', 'businesses', 'businesses?q=cupcakes&minRating=4.5&level=trusted,premium&available=true&sort=reviews', 'businesses/atelier-yasmina']) expect([path, (await new Client().get(`/${path}`)).status]).toEqual([path, 200]);
  });
  it('pages without gaps or repeats', async () => {
    const api = await admin();
    const seen: string[] = [];
    let cursor: string | null = null;
    let total = 0;
    do {
      const { body } = await api.get(`/admin/customers?limit=40${cursor ? `&cursor=${cursor}` : ''}`) as { body: { data: { id: string }[]; nextCursor: string | null; total: number } };
      seen.push(...body.data.map((row) => row.id));
      ({ nextCursor: cursor, total } = body);
    } while (cursor);
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen.length).toBe(total);
  });
  it('never lists a bakery that is not approved', async () => {
    const { body } = await new Client().get('/businesses?limit=100');
    expect(body.data.map((b: { name: string }) => b.name)).not.toContain('Gâteaux Oranais Express');
    expect((await new Client().get('/businesses/atelier-makrout-el-bey')).status).toBe(404);
  });
});

describe('admin actions', () => {
  it('approves a bakery only after its document is verified, with a reason', async () => {
    const api = await admin();
    const { id } = await db.business.findFirstOrThrow({ where: { name: 'Atelier Makrout El Bey' } });
    const act = (action: string, why = reason) => api.post(`/admin/businesses/${id}/action`, { action, reason: why });
    expect((await act('approve')).body.code).toBe('DOCS_NOT_VERIFIED');
    expect((await act('verify_docs', 'ok')).body.errors[0].field).toBe('reason');
    expect((await act('verify_docs')).body.docsVerified).toBe(true);
    expect((await act('approve')).body.status).toBe('approved');
    expect((await act('approve')).body.code).toBe('INVALID_TRANSITION');
    expect(await db.auditLog.count({ where: { targetId: id } })).toBe(2);
    expect((await new Client().get('/businesses/atelier-makrout-el-bey')).status).toBe(200);
  });
  it('moves part of a flagged order to bakeries with room', async () => {
    const api = await admin();
    const order = await db.order.findUniqueOrThrow({ where: { number: 4847 } });
    const { id: yasmina } = await db.business.findFirstOrThrow({ where: { name: 'Atelier Yasmina' } });
    const { id: fatima } = await db.business.findFirstOrThrow({ where: { name: 'Dar El Halwa Fatima' } });
    const move = (toBusinessId: string, quantity: number) => api.post(`/admin/orders/${order.id}/intervene`, { reallocations: [{ toBusinessId, quantity }], reason });
    expect((await move(yasmina, 3200)).body.code).toBe('CAPACITY_EXCEEDED');
    const { status, body } = await move(yasmina, 100);
    expect(status).toBe(200);
    expect(body).toMatchObject({ stage: 'matching', flag: 'capacity_alert', missing: 3100 });
    const allocation = body.allocations[0];
    const swap = await api.post(`/admin/orders/${order.id}/intervene`, { reallocations: [{ fromAllocationId: allocation.id, toBusinessId: fatima, quantity: 100 }], reason });
    expect(swap.body.allocations.map((a: { response: string }) => a.response)).toEqual(['replaced', 'pending']);
    expect(swap.body.allocations[1].amount).toBe(allocation.amount);
  });
  it('can hide a review but never change it', async () => {
    const api = await admin();
    const report = await db.contentReport.findFirstOrThrow({ where: { target: 'review', status: 'queued' }, include: { review: true } });
    expect((await api.post(`/admin/reports/${report.id}/action`, { action: 'restrict', reason })).status).toBe(200);
    expect((await api.post(`/admin/reports/${report.id}/action`, { action: 'dismiss', reason })).body.code).toBe('ALREADY_DECIDED');
    const review = await db.review.findUniqueOrThrow({ where: { id: report.reviewId! } });
    expect(review).toMatchObject({ visibility: 'restricted', body: report.review!.body, rating: report.review!.rating });
  });
  it('decides a dispute once, within the bakery’s share', async () => {
    const api = await admin();
    const { id } = await db.dispute.findUniqueOrThrow({ where: { number: 879 } });
    const decide = (refundAmount: number) => api.post(`/admin/disputes/${id}/decision`, { outcome: 'partial_refund', refundAmount, reason });
    expect((await decide(9_999_999)).status).toBe(400);
    expect((await decide(4000)).body).toMatchObject({ status: 'resolved', refundAmount: 4000 });
    expect((await decide(4000)).body.code).toBe('ALREADY_DECIDED');
    expect((await (await customer('mehdi')).get(`/disputes/${id}`)).body.decisionReason).toBe(reason);
    expect((await (await customer('salma')).get(`/disputes/${id}`)).status).toBe(404);
  });
  it('signs a suspended customer out at once', async () => {
    const api = await admin();
    const client = await customer('kenza');
    const { id } = await db.user.findUniqueOrThrow({ where: { email: 'kenza@delica.test' } });
    await api.post(`/admin/customers/${id}/action`, { action: 'suspend', reason });
    expect((await client.get('/orders')).status).toBe(401);
    expect((await new Client().post('/auth/login', { identifier: 'kenza@delica.test', password: 'Delica2026!' })).body.code).toBe('ACCOUNT_SUSPENDED');
    await api.post(`/admin/customers/${id}/action`, { action: 'reinstate', reason });
  });
  it('sends an announcement to its audience only', async () => {
    const api = await admin();
    const { body } = await api.post('/admin/announcements', { audience: 'all_owners', headline: 'A test message', body: 'Only bakers should see this.', send: true });
    expect(body).toMatchObject({ status: 'sent', readRate: 0, recipients: await db.user.count({ where: { role: 'owner', status: { not: 'suspended' } } }) });
    expect((await api.call('DELETE', `/admin/announcements/${body.id}`)).status).toBe(409);
  });
  it('leaves the taxonomy to the lead admin', async () => {
    const body = { name: 'Ice Cream', sortOrder: 60, minBatch: 20, keywords: ['glace'] };
    const second = await signIn('yacine@delica.test', 'Delica2026!', 'admin');
    expect((await second.post('/admin/categories', body)).status).toBe(403);
    const lead = await admin();
    const tree = (await lead.post('/admin/categories', body)).body;
    const { id } = tree.find((c: { name: string }) => c.name === 'Ice Cream');
    expect((await lead.call('DELETE', `/admin/categories/${id}`)).status).toBe(200);
    const used = await db.category.findUniqueOrThrow({ where: { slug: 'baklawa' } });
    expect((await lead.call('DELETE', `/admin/categories/${used.id}`)).body.code).toBe('IN_USE');
  });
  it('keeps an audit log nobody can rewrite', async () => {
    await expect(db.auditLog.deleteMany()).rejects.toThrow();
    await expect(db.auditLog.updateMany({ data: { reason: 'changed' } })).rejects.toThrow();
  });
});

it('lets a baker manage products, portfolio and replies', async () => {
  const api = await baker('Koujina Douce');
  const product = (await api.post('/baker/products', { name: 'Brioche', price: 300, unit: 'piece' })).body;
  expect((await api.call('PATCH', `/baker/products/${product.id}`, { price: 350 })).body.price).toBe(350);
  expect((await (await baker('Atelier Yasmina')).call('DELETE', `/baker/products/${product.id}`)).status).toBe(404);
  expect((await api.call('DELETE', `/baker/products/${product.id}`)).status).toBe(200);
  const photo = await api.upload();
  const post = (await api.post('/baker/portfolio', { mediaId: photo.body.id, title: 'Morning brioche' })).body;
  expect((await new Client().get(post.mediaUrl.replace('/api/v1', ''))).status).toBe(200);
  expect((await api.call('DELETE', `/baker/portfolio/${post.id}`)).status).toBe(200);
  const review = (await api.get('/baker/reviews')).body.data[0];
  expect((await api.call('PUT', `/baker/reviews/${review.id}/reply`, { reply: 'Saha, thank you!' })).body.reply).toBe('Saha, thank you!');
});
