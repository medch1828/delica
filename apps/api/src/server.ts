import { buildApp } from './app';
import { db } from './db';
import { env } from './env';
import { SWEEP_EVERY, runSweep } from './jobs';

const app = await buildApp();
await app.ready();
// Not awaited: Vercel takes over the listening, so the answer would never come there. A failure still ends the process.
void app.listen({ port: env.API_PORT, host: '0.0.0.0' });

// On Vercel, requests start the sweep instead. See app.ts.
const timer = env.VERCEL ? undefined : setInterval(() => void runSweep(app.log), SWEEP_EVERY);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    clearInterval(timer);
    await app.close();
    await db.$disconnect();
    process.exit(0);
  });
}
