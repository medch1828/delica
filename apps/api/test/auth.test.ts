import { describe, expect, it } from 'vitest';
import { Client, admin, app, baker, customer, db, signIn } from './helpers';

const newCustomer = (changes: object = {}) => ({ role: 'customer', fullName: 'Test Person', email: `t${Math.random().toString(36).slice(2)}@delica.test`, wilayaCode: 16, password: 'a-good-password', ...changes });
const newPhone = () => `0661${String(Math.floor(Math.random() * 1e6)).padStart(6, '0')}`;

describe('accounts', () => {
  it('registers, reads the profile and signs out', async () => {
    const client = new Client();
    expect((await client.get('/auth/me')).body).toBeNull();
    const created = await client.post('/auth/register', newCustomer());
    expect(created).toMatchObject({ status: 201, body: { role: 'customer', business: null } });
    expect(JSON.stringify(created.body)).not.toContain('password');
    expect((await client.get('/auth/me')).body.fullName).toBe('Test Person');
    await client.post('/auth/logout');
    expect((await client.get('/auth/me')).body).toBeNull();
  });
  it('explains what is wrong with each field', async () => {
    const { status, body } = await new Client().post('/auth/register', newCustomer({ email: 'nope', password: 'short' }));
    expect(status).toBe(400);
    expect(body).toMatchObject({ code: 'VALIDATION_FAILED', status: 400 });
    expect(body.errors.map((e: { field: string }) => e.field)).toEqual(expect.arrayContaining(['email', 'password']));
  });
  it('refuses a second account with the same email, and never lets anyone register as admin', async () => {
    expect((await new Client().post('/auth/register', newCustomer({ email: 'AMIRA@delica.test' })))).toMatchObject({ status: 409, body: { code: 'ALREADY_REGISTERED' } });
    expect((await new Client().post('/auth/register', newCustomer({ role: 'lead_admin' }))).status).toBe(400);
  });
  it('gives a new baker a kitchen that still needs approval', async () => {
    const client = new Client('kitchen');
    const { status, body } = await client.post('/auth/register', { role: 'owner', fullName: 'Test Baker', phone: newPhone(), wilayaCode: 16, password: '7391' });
    expect(status).toBe(201);
    expect(body.business).toMatchObject({ status: 'pending', onboardingStep: 1 });
    expect((await client.call('PATCH', '/baker/business', { onboardingStep: 4 })).status).toBe(400);
  });
  it('locks the account after five wrong PINs', async () => {
    const phone = newPhone();
    await new Client('kitchen').post('/auth/register', { role: 'owner', fullName: 'Locked Baker', phone, wilayaCode: 16, password: '7391' });
    const client = new Client('kitchen');
    for (let i = 0; i < 5; i++) expect((await client.post('/auth/login', { identifier: phone, password: '0000' })).status).toBe(401);
    expect(await client.post('/auth/login', { identifier: phone, password: '7391' })).toMatchObject({ status: 423, body: { code: 'ACCOUNT_LOCKED' } });
  });
  it('resets a password with a code, which works once and ends other sessions', async () => {
    const person = newCustomer();
    const first = new Client();
    await first.post('/auth/register', person);
    const { body } = await new Client().post('/auth/password/forgot', { identifier: person.email });
    const reset = { identifier: person.email, code: body.devCode, password: 'another-password' };
    expect((await new Client().post('/auth/password/reset', { ...reset, code: body.devCode === '000000' ? '000001' : '000000' })).status).toBe(400);
    expect((await new Client().post('/auth/password/reset', reset)).status).toBe(200);
    expect((await new Client().post('/auth/password/reset', reset)).status).toBe(400);
    expect((await first.post('/auth/refresh')).status).toBe(401);
    await signIn(person.email, 'another-password');
  });
  it('does not reveal whether an account exists', async () => {
    const { status, body } = await new Client().post('/auth/password/forgot', { identifier: 'nobody@delica.test' });
    expect({ status, body }).toEqual({ status: 200, body: { ok: true } });
  });
});

describe('sessions', () => {
  it('needs a code for admins', async () => {
    const client = new Client('admin');
    const { body } = await client.post('/auth/login', { identifier: 'admin@delica.test', password: 'Delica2026!' });
    expect(body.mfa).toBe(true);
    expect((await client.get('/admin/counts')).status).toBe(401);
    expect((await client.post('/auth/login/verify', { challengeId: body.challengeId, code: body.devCode })).status).toBe(200);
    expect((await client.get('/admin/counts')).status).toBe(200);
  });
  it('rotates the refresh token and ends the whole session when an old one is reused later', async () => {
    const client = await customer('salma');
    const stolen = client.cookies.delica_marketplace_refresh!;
    expect((await client.post('/auth/refresh')).status).toBe(200);
    expect(client.cookies.delica_marketplace_refresh).not.toBe(stolen);
    const thief = new Client();
    thief.cookies = { delica_marketplace_refresh: stolen };
    expect((await thief.post('/auth/refresh')).status).toBe(200); // Two tabs refreshing at once are fine
    await db.session.updateMany({ where: { rotatedAt: { not: null } }, data: { rotatedAt: new Date(Date.now() - 60_000) } });
    thief.cookies = { delica_marketplace_refresh: stolen };
    expect((await thief.post('/auth/refresh')).status).toBe(401);
    expect((await client.post('/auth/refresh')).status).toBe(401);
  });
  it('keeps each role in its own area', async () => {
    const [c, b, a] = await Promise.all([customer(), baker('Dar El Halwa Fatima'), admin()]);
    expect((await c.get('/admin/overview')).status).toBe(403);
    expect((await c.get('/baker/dashboard')).status).toBe(403);
    expect((await b.get('/admin/overview')).status).toBe(403);
    expect((await b.get('/orders')).status).toBe(403);
    expect((await a.get('/baker/dashboard')).status).toBe(403);
    expect((await new Client().get('/orders')).status).toBe(401);
  });
  it('signs people in to the app of their account only', async () => {
    const { owner } = await db.business.findFirstOrThrow({ where: { name: 'Dar El Halwa Fatima' }, include: { owner: true } });
    const accounts = { marketplace: ['amira@delica.test', 'Delica2026!'], kitchen: [owner.phone!, '2580'], admin: ['yacine@delica.test', 'Delica2026!'] } as const;
    for (const app of ['marketplace', 'kitchen', 'admin'] as const) for (const [own, [identifier, password]] of Object.entries(accounts)) {
      const client = new Client(app);
      const { status, body } = await client.post('/auth/login', { identifier, password });
      if (own === app) expect(status).toBe(200);
      else {
        expect({ status, code: body.code }).toEqual({ status: 403, code: 'WRONG_APP' });
        expect(client.cookies).toEqual({});
      }
    }
    expect((await new Client('kitchen').post('/auth/register', newCustomer())).body.code).toBe('WRONG_APP');
    // A wrong password never tells what kind of account it is.
    expect((await new Client().post('/auth/login', { identifier: 'yacine@delica.test', password: 'wrong-password' })).body.code).toBe('INVALID_CREDENTIALS');
  });
  it('keeps the sign-ins of the apps apart in one browser', async () => {
    const [c, b] = await Promise.all([customer(), baker('Dar El Halwa Fatima')]);
    const cookies = { ...c.cookies, ...b.cookies };
    c.cookies = { ...cookies };
    b.cookies = { ...cookies };
    expect((await c.get('/auth/me')).body.role).toBe('customer');
    expect((await b.get('/auth/me')).body.role).toBe('owner');
    const visitor = new Client('admin');
    visitor.cookies = { ...cookies };
    expect((await visitor.get('/auth/me')).body).toBeNull();
    await c.post('/auth/logout');
    expect((await c.get('/auth/me')).body).toBeNull();
    expect((await b.get('/auth/me')).body.role).toBe('owner');
  });
  it('refuses writes that one app sends to another', async () => {
    const client = await customer();
    expect(await client.post('/notifications/read', {}, { origin: 'http://localhost:3001' })).toMatchObject({ status: 403, body: { code: 'FORBIDDEN_ORIGIN' } });
  });
  it('refuses writes that come from another website', async () => {
    const client = await customer();
    expect(await client.post('/notifications/read', {}, { origin: 'https://evil.example' })).toMatchObject({ status: 403, body: { code: 'FORBIDDEN_ORIGIN' } });
  });
  it('answers unknown addresses and bad ids in the same error format', async () => {
    expect((await new Client().get('/nothing-here')).body).toMatchObject({ status: 404, code: 'NOT_FOUND' });
    expect((await (await customer()).get('/orders/not-an-id')).status).toBe(400);
    const health = await app.inject('/health');
    expect(health.json()).toEqual({ ok: true });
  });
});
