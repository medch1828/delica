// Draws the home screen icons from the logo: npm run app-icons -w @delica/ui
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const file = (path) => fileURLToPath(new URL(`../public/${path}`, import.meta.url));
const mark = readFileSync(file('brand/mark.svg'));
mkdirSync(file('icons'), { recursive: true });

/** `share` is how much of the width the logo takes. `radius` rounds the corners; phones cut the other icons themselves. */
async function icon(name, size, share, radius = 0) {
  const logo = await sharp(mark, { density: 1600 }).resize({ width: Math.round(size * share), height: Math.round(size * share), fit: 'inside' }).toBuffer();
  const tile = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${size * radius}" fill="#563475"/></svg>`);
  await sharp(tile).composite([{ input: logo }]).png({ compressionLevel: 9 }).toFile(file(`icons/${name}.png`));
}
await icon('icon-192', 192, 0.8, 0.25);
await icon('icon-512', 512, 0.8, 0.25);
await icon('maskable-512', 512, 0.6);
await icon('apple-touch-icon', 180, 0.74);
console.log('4 icons written to public/icons');
