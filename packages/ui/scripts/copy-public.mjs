// Gives an app its own copy of the logo, icons, photos and service worker. Runs before `next dev` and `next build`, in the folder of the app.
import { cpSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

cpSync(fileURLToPath(new URL('../public', import.meta.url)), 'public', { recursive: true });
