/**
 * The database and the API. All three apps use them, so they run in a window of their own.
 * npm run services        (the start files open this by themselves)
 */
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { TOOLS, apiIsReady, apiPort, createSettings, isOpen, path, settings, wait } from './common.mjs';

const API = path('apps/api');
const children = [];
let stopping = false;

/** Keeps the window open, so the reason can be read. */
function fail(message) {
  console.error(`\n${message}\n\nYou can close this window.`);
  setInterval(() => {}, 60_000);
  return new Promise(() => {});
}
function start(name, args) {
  const child = spawn(process.execPath, args, { cwd: API, stdio: ['ignore', 'pipe', 'inherit'] });
  child.stdout.pipe(process.stdout);
  child.once('exit', (code) => { if (!stopping) void fail(`${name} stopped (code ${code}).`); });
  children.push(child);
  return child;
}
const run = (args) => spawnSync(process.execPath, args, { cwd: API, stdio: 'inherit' }).status === 0;

// Two apps may be started at the same moment. Only one of them gets this port, and the other leaves.
const guard = createServer().listen(47391, '127.0.0.1');
await new Promise((done) => {
  guard.once('listening', done).once('error', () => { console.log('The database and the API are already being started.'); process.exit(0); });
});

if (await apiIsReady()) {
  console.log('The database and the API are already running.');
  process.exit(0);
}

createSettings();
const database = new URL(settings().DATABASE_URL);
const port = Number(database.port || 5432);
if (!(await isOpen(port, database.hostname))) {
  if (!['localhost', '127.0.0.1'].includes(database.hostname) || port !== 5433) await fail(`The database at ${database.host} does not answer. Start it, or check DATABASE_URL in the .env file.`);
  console.log('Starting the database...');
  const child = start('The database', [TOOLS.tsx, 'scripts/local-db.ts']);
  await new Promise((done) => { child.stdout.on('data', (text) => { if (String(text).includes('is running')) done(); }); });
}
console.log('Preparing the tables and the sample data...');
if (!run([TOOLS.prisma, 'migrate', 'deploy'])) await fail('The tables could not be prepared.');
if (!run([TOOLS.tsx, 'prisma/seed.ts'])) await fail('The sample data could not be added.');

console.log('Starting the API...');
if (await isOpen(apiPort())) await fail(`Another program uses port ${apiPort()}, which the API needs.`);
start('The API', [TOOLS.tsx, 'watch', '--clear-screen=false', 'src/server.ts']);
while (!(await apiIsReady())) await wait(500);
console.log('\nThe database and the API are running. Keep this window open while you use Delica.\n');

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    // Ctrl+C reaches the database and the API too. They close by themselves.
    void Promise.all(children.map((child) => new Promise((done) => { if (child.exitCode === null) child.once('exit', done); else done(); }))).then(() => process.exit(0));
    setTimeout(() => process.exit(0), 8000);
  });
}
