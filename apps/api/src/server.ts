import { buildApp } from './app';
import { db } from './db';
import { env } from './env';
import { sweep } from './jobs';

const app = await buildApp();
await app.listen({ port: env.API_PORT, host: '0.0.0.0' });

let running = false;
const timer = setInterval(async () => {
  if (running) return;
  running = true;
  await sweep().catch((error: unknown) => app.log.error(error, 'The background sweep failed'));
  running = false;
}, 60_000);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    clearInterval(timer);
    await app.close();
    await db.$disconnect();
    process.exit(0);
  });
}
