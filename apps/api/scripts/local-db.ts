/** Starts a PostgreSQL server for development without Docker. Data is kept in apps/api/.data/postgres. */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';

const databaseDir = resolve(import.meta.dirname, '../.data/postgres');
const postgres = new EmbeddedPostgres({
  databaseDir,
  user: 'delica',
  password: 'delica',
  port: Number(process.env.LOCAL_DB_PORT ?? 5433),
  persistent: true,
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
  onLog: () => {},
});

const isNew = !existsSync(resolve(databaseDir, 'PG_VERSION'));
if (isNew) await postgres.initialise();
await postgres.start();
if (isNew) await postgres.createDatabase('delica');
console.log('PostgreSQL is running on localhost:5433. Press Ctrl+C to stop it.');

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
  process.on(signal, () => void postgres.stop().then(() => process.exit(0)));
}
