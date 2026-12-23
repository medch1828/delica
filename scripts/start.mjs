/**
 * Starts one app, with everything it needs: node scripts/start.mjs marketplace | kitchen | admin
 * Closing the window stops this app only.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { APPS, TOOLS, apiIsReady, ask, createSettings, isOpen, path, wait } from './common.mjs';

const key = process.argv[2];
const app = APPS[key];
const browser = !process.argv.includes('--no-browser');
const stop = (message) => { console.error(`\n${message}`); process.exit(1); };
if (!app) stop(`Choose an app: ${Object.keys(APPS).join(', ')}`);
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 12)) stop(`Delica needs Node.js 22.12 or newer. This computer has ${process.versions.node}. Get it from https://nodejs.org`);

const url = `http://localhost:${app.port}`;
const windows = process.platform === 'win32';
function open() {
  if (!browser) return;
  const [command, ...args] = windows ? ['cmd', '/c', 'start', '', url] : process.platform === 'darwin' ? ['open', url] : ['xdg-open', url];
  spawn(command, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
}
/** Which Delica app answers here: its name, or nothing. */
const running = async () => (await ask(`${url}/sw.js`))?.headers.get('x-delica-app');

console.log(`${app.name}\n`);
if ((await running()) === key) {
  console.log(`It is already running at ${url}`);
  open();
  process.exit(0);
}
if (await isOpen(app.port)) stop(`Another program uses port ${app.port}, which ${app.name} needs. Close that program and try again.`);

createSettings();
if (Object.values(TOOLS).some((file) => !existsSync(file))) {
  console.log('Installing the packages. This happens once and takes a few minutes...');
  if (spawnSync('npm install --loglevel=error', { cwd: path(), stdio: 'inherit', shell: true }).status) stop('The packages could not be installed. Check your internet connection and try again.');
}

if (!(await apiIsReady())) {
  console.log('Starting the database and the API...');
  const services = path('scripts/services.mjs');
  if (windows) spawn('cmd.exe', ['/d', '/s', '/c', `"start "Delica database and API" /min "${process.execPath}" "${services}""`], { windowsVerbatimArguments: true, stdio: 'ignore', detached: true }).unref();
  else spawn(process.execPath, [services], { stdio: 'ignore', detached: true }).unref();
  const end = Date.now() + 180_000;
  while (!(await apiIsReady())) {
    if (Date.now() > end) stop('The database and the API did not start. The window "Delica database and API" shows why.');
    await wait(700);
  }
}

const folder = path('apps', key);
if (spawnSync(process.execPath, [path('packages/ui/scripts/copy-public.mjs')], { cwd: folder, stdio: 'inherit' }).status) stop('The pictures could not be copied.');
const server = spawn(process.execPath, [TOOLS.next, 'dev', '-p', String(app.port)], { cwd: folder, stdio: 'inherit' });
let ended = false;
server.once('exit', (code) => { ended = true; process.exit(code ?? 0); });
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => server.kill());
while (!ended && (await running()) !== key) await wait(400);
process.title = app.name; // Next.js gives every window the same name.
console.log(`\n${app.name} is ready: ${url}\nKeep this window open while you use it. Close it to stop ${app.name}.\n`);
open();
