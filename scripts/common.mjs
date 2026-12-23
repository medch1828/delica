import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

export const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
export const path = (...parts) => join(ROOT, ...parts);
export const APPS = {
  marketplace: { name: 'Delica Marketplace', port: 3000 },
  kitchen: { name: 'Delica Kitchen', port: 3001 },
  admin: { name: 'Delica Admin Console', port: 3002 },
};
/** The programs in node_modules are started with this same Node.js, without npm in between. */
export const TOOLS = {
  next: path('node_modules/next/dist/bin/next'),
  prisma: path('node_modules/prisma/build/index.js'),
  tsx: path('node_modules/tsx/dist/cli.mjs'),
};
export const settings = () => (existsSync(path('.env')) ? parseEnv(readFileSync(path('.env'), 'utf8')) : {});
/** Makes the settings file on the first start, with its own secret. */
export function createSettings() {
  if (existsSync(path('.env'))) return;
  writeFileSync(path('.env'), readFileSync(path('.env.example'), 'utf8').replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${randomBytes(48).toString('base64url')}`));
  console.log('Created the settings file .env');
}
export const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });

export const isOpen = (port, host = 'localhost') => new Promise((done) => {
  const socket = connect({ port, host, autoSelectFamily: true });
  const end = (open) => { socket.destroy(); done(open); };
  socket.setTimeout(1500, () => end(false)).once('connect', () => end(true)).once('error', () => end(false));
});
/** The answer of an address, or null when nothing answers. */
export const ask = (url, ms = 3000) => fetch(url, { signal: AbortSignal.timeout(ms) }).catch(() => null);
export const apiPort = () => Number(settings().API_PORT ?? 4000);
export const apiIsReady = async () => Boolean((await ask(`http://localhost:${apiPort()}/health`))?.ok);
