import type { InjectOptions } from 'fastify';
import sharp from 'sharp';
import { afterAll, beforeAll, expect } from 'vitest';
import type { AppName } from '@delica/shared';
import { buildApp } from '../src/app';
import { db } from '../src/db';

export let app: Awaited<ReturnType<typeof buildApp>>;
beforeAll(async () => { app = await buildApp(); });
afterAll(async () => { await app.close(); await db.$disconnect(); });
export { db };

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
const ORIGINS: Record<AppName, string> = { marketplace: 'http://localhost:3000', kitchen: 'http://localhost:3001', admin: 'http://localhost:3002' };
/** One of the three apps in a browser: keeps its cookies between requests. */
export class Client {
  constructor(readonly app: AppName = 'marketplace') {}
  cookies: Record<string, string> = {};
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async call(method: Method, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<{ status: number; body: any }> {
    const options: InjectOptions = { method, url: `/${this.app}/api/v1${path}`, cookies: this.cookies, headers: { origin: ORIGINS[this.app], ...headers } };
    if (body !== undefined) options.payload = body as object;
    const response = await app.inject(options);
    for (const { name, value } of response.cookies) {
      if (value) this.cookies[name] = value;
      else delete this.cookies[name];
    }
    return { status: response.statusCode, body: response.body && response.headers['content-type']?.includes('json') ? response.json() : response.body };
  }
  get = (path: string) => this.call('GET', path);
  post = (path: string, body: unknown = {}, headers?: Record<string, string>) => this.call('POST', path, body, headers);

  async upload(name = 'photo.png', isPrivate = false, data?: Buffer) {
    const file = data ?? await sharp({ create: { width: 60, height: 40, channels: 3, background: '#563475' } }).png().toBuffer();
    const boundary = 'delica-test';
    const payload = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${name}"\r\nContent-Type: application/octet-stream\r\n\r\n`), file, Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    return this.call('POST', `/uploads?private=${isPrivate}`, payload, { 'content-type': `multipart/form-data; boundary=${boundary}` });
  }
}

export async function signIn(identifier: string, password: string, from: AppName = 'marketplace') {
  const client = new Client(from);
  const { status, body } = await client.post('/auth/login', { identifier, password });
  expect(status).toBe(200);
  if (body.mfa) expect((await client.post('/auth/login/verify', { challengeId: body.challengeId, code: body.devCode })).status).toBe(200);
  return client;
}
export const customer = (name = 'amira') => signIn(`${name}@delica.test`, 'Delica2026!');
let adminSession: Promise<Client> | undefined;
/** One session per test file: admins can only ask for five codes an hour. */
export const admin = () => (adminSession ??= signIn('admin@delica.test', 'Delica2026!', 'admin'));
/** Signs in as the owner of a sample bakery. */
export async function baker(name: string) {
  const { owner } = await db.business.findFirstOrThrow({ where: { name }, include: { owner: true } });
  return signIn(owner.phone!, '2580', 'kitchen');
}
export const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
export const orderBody = (changes: object = {}) => ({
  item: 'Almond baklawa', quantity: 100, budgetMin: 15_000, budgetMax: 25_001, deadlineAt: inDays(60), fulfilment: 'delivery', address: '14 Rue Didouche Mourad', wilayaCode: 16, ...changes,
});
