import { afterAll, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app';
import { Client, admin, app, baker, customer, db, signIn } from './helpers';

/** The API as it runs on Vercel, as a public demo. Set before the API reads its settings. */
const files = vi.hoisted(() => {
  Object.assign(process.env, {
    NODE_ENV: 'production', EXPOSE_DEV_CODES: 'false', CODE_WEBHOOK_URL: '', DEMO_MODE: 'true', VERCEL: '1',
    INTERNAL_KEY: 'internal-key-that-only-the-apps-know', BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_test_token',
  });
  return new Map<string, Buffer>();
});
// The real store is a paid service on the internet. This one keeps the files in memory and answers in the same way.
vi.mock('@vercel/blob', () => ({
  put: async (key: string, data: Buffer, options: { access: string }) => {
    if (options.access !== 'private') throw new Error('Files must be stored as private');
    files.set(key, data);
  },
  get: async (key: string, options: { headers?: Record<string, string> }) => {
    const data = files.get(key);
    if (!data) return null;
    const [, from, to] = /^bytes=(\d+)-(\d+)$/.exec(options.headers?.range ?? '') ?? [];
    const part = from ? data.subarray(Number(from), Number(to) + 1) : data;
    return {
      statusCode: 200, stream: new Blob([new Uint8Array(part)]).stream(),
      headers: new Headers({ 'content-length': String(part.length), ...(from && { 'content-range': `bytes ${from}-${to}/${data.length}` }) }),
    };
  },
}));

const KEY = 'internal-key-that-only-the-apps-know';
const from = (visitor: string, key = KEY) => ({ 'x-delica-visitor': visitor, 'x-delica-key': key });
const PASSWORD = 'Delica2026!';
const BAKER = '0550000001';
// The other test files use the same database, where an admin may only ask for five codes an hour.
afterAll(() => db.verificationCode.deleteMany());

describe('a public demo', () => {
  it('shows the sign-in code to an admin, but only after the right password', async () => {
    const wrong = await new Client('admin').post('/auth/login', { identifier: 'admin@delica.test', password: 'wrong-password' }, from('1.0.0.1'));
    expect(wrong.status).toBe(401);
    expect(JSON.stringify(wrong.body)).not.toContain('devCode');
    expect((await (await admin()).get('/admin/counts')).status).toBe(200);
  });
  it('lets many visitors use the sample admin in the same hour', async () => {
    for (let i = 0; i < 7; i++) {
      expect((await new Client('admin').post('/auth/login', { identifier: 'admin@delica.test', password: PASSWORD }, from(`1.0.1.${i}`))).status).toBe(200);
    }
  });
  it('never gives out a password reset code, and does not reveal whether an account exists', async () => {
    const answers = await Promise.all(['amira@delica.test', 'nobody@delica.test'].map((identifier) => new Client().post('/auth/password/forgot', { identifier }, from('1.0.0.2'))));
    for (const answer of answers) expect(answer).toMatchObject({ status: 503, body: { code: 'CODES_UNAVAILABLE' } });
    expect(answers[0]).toEqual(answers[1]);
  });
  it('does not lock a sample account after wrong passwords', async () => {
    for (let i = 0; i < 6; i++) {
      expect((await new Client().post('/auth/login', { identifier: 'amira@delica.test', password: 'wrong-password' }, from('1.0.0.3'))).status).toBe(401);
    }
    await customer('amira');
  });
  it('still locks every other account', async () => {
    const person = { role: 'customer', fullName: 'Test Person', email: `o${Date.now()}@delica.test`, wilayaCode: 16, password: 'a-good-password' };
    await new Client().post('/auth/register', person);
    for (let i = 0; i < 5; i++) await new Client().post('/auth/login', { identifier: person.email, password: 'wrong-password' }, from('1.0.0.4'));
    expect((await new Client().post('/auth/login', { identifier: person.email, password: person.password }, from('1.0.0.4'))).status).toBe(423);
  });
  it('keeps the sign-in details of the sample accounts', async () => {
    const client = await signIn(BAKER, '2580', 'kitchen');
    expect(await client.post('/me/password', { current: '2580', next: '7391' })).toMatchObject({ status: 403, body: { code: 'DEMO_ACCOUNT' } });
    expect(await client.call('PATCH', '/me', { phone: '0661999999' })).toMatchObject({ status: 403, body: { code: 'DEMO_ACCOUNT' } });
    expect((await client.call('PATCH', '/me', { fullName: 'Fatima Zohra Amrani' })).status).toBe(200);
  });
  it('does not let an admin suspend the sample accounts', async () => {
    const console = await admin();
    const { id } = await db.user.findFirstOrThrow({ where: { email: 'amira@delica.test' } });
    const kitchen = await db.business.findFirstOrThrow({ where: { name: 'Dar El Halwa Fatima' } });
    const body = { action: 'suspend', reason: 'A visitor tries to break the demo' };
    expect(await console.post(`/admin/customers/${id}/action`, body)).toMatchObject({ status: 403, body: { code: 'DEMO_ACCOUNT' } });
    expect(await console.post(`/admin/businesses/${kitchen.id}/action`, body)).toMatchObject({ status: 403, body: { code: 'DEMO_ACCOUNT' } });
    const other = await db.user.findFirstOrThrow({ where: { email: 'kenza@delica.test' } });
    expect((await console.post(`/admin/customers/${other.id}/action`, body)).status).toBe(200);
    expect((await console.post(`/admin/customers/${other.id}/action`, { ...body, action: 'reinstate' })).status).toBe(200);
  });
});

describe('on Vercel', () => {
  it('keeps uploads in the private store and sends them back, whole or in part', async () => {
    const client = await customer('salma');
    const { status, body } = await client.upload();
    expect(status).toBe(201);
    const [stored] = [...files.values()];
    const url = `/marketplace${body.url}`;
    const whole = await app.inject(url);
    expect(whole.statusCode).toBe(200);
    expect(whole.headers).toMatchObject({ 'content-type': 'image/webp', 'accept-ranges': 'bytes', 'cache-control': 'public, max-age=31536000, immutable' });
    expect(whole.rawPayload.equals(stored!)).toBe(true);
    // Phones ask for a video in parts.
    const part = await app.inject({ url, headers: { range: 'bytes=2-5' } });
    expect(part.statusCode).toBe(206);
    expect(part.headers['content-range']).toBe(`bytes 2-5/${stored!.length}`);
    expect(part.rawPayload.equals(stored!.subarray(2, 6))).toBe(true);
  });
  it('shows a private file only to its owner', async () => {
    const owner = await baker('Dar El Halwa Fatima');
    const { body } = await owner.upload('register.png', true);
    const path = body.url.replace('/api/v1', '');
    expect((await owner.get(path)).status).toBe(200);
    expect((await new Client('kitchen').get(path)).status).toBe(404);
  });
  it('tells caches in between never to keep an answer', async () => {
    expect((await app.inject('/marketplace/api/v1/auth/me')).headers['cache-control']).toBe('private, no-store');
  });
  it('counts requests per visitor when the marketplace asks for them, and believes nobody else', async () => {
    const left = async (headers: Record<string, string>) => Number((await app.inject({ url: '/health', headers })).headers['x-ratelimit-remaining']);
    const first = await left(from('9.9.9.1'));
    expect(await left(from('9.9.9.2'))).toBe(first);
    expect(await left(from('9.9.9.1'))).toBe(first - 1);
    const guessed = await left(from('9.9.9.3', 'a-guess'));
    expect(await left(from('9.9.9.4', 'a-guess'))).toBe(guessed - 1);
  });
  it('does the timed work when a visitor comes, because timers stand still there', async () => {
    const offer = await db.allocation.findFirstOrThrow({ where: { response: 'pending', order: { stage: { not: 'cancelled' } } } });
    await db.allocation.update({ where: { id: offer.id }, data: { respondBy: new Date(Date.now() - 60_000) } });
    const fresh = await buildApp();
    await fresh.inject('/health');
    await vi.waitFor(async () => expect((await db.allocation.findUniqueOrThrow({ where: { id: offer.id } })).response).toBe('expired'), { timeout: 5000 });
    await fresh.close();
  });
});
