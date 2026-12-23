import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';

/** Starts a separate PostgreSQL for the tests, unless TEST_DATABASE_URL points to one (as in CI). Development data is never touched. */
export default async function setup() {
  let stop = async () => {};
  if (!process.env.TEST_DATABASE_URL) {
    const databaseDir = resolve(import.meta.dirname, '../.data/test-postgres');
    const postgres = new EmbeddedPostgres({
      databaseDir, user: 'delica', password: 'delica', port: 5434, persistent: true, initdbFlags: ['--encoding=UTF8', '--locale=C'], onLog: () => {},
    });
    const isNew = !existsSync(resolve(databaseDir, 'PG_VERSION'));
    if (isNew) await postgres.initialise();
    await postgres.start();
    if (!isNew) await postgres.dropDatabase('delica_test').catch(() => {});
    await postgres.createDatabase('delica_test');
    stop = () => postgres.stop();
  }
  await import('./env');
  const run = (command: string) => execSync(command, { cwd: resolve(import.meta.dirname, '..'), env: process.env, stdio: 'pipe' });
  run('npx prisma migrate deploy');
  run('npx tsx prisma/seed.ts');
  return stop;
}
