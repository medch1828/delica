import { build } from 'esbuild';

await build({
  entryPoints: { server: 'src/server.ts', seed: 'prisma/seed.ts' },
  outdir: 'dist',
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  sourcemap: true,
  // Packages stay in node_modules. The shared workspace package is TypeScript source, so it is bundled.
  packages: 'external',
  alias: { '@delica/shared': '../../packages/shared/src/index.ts' },
});
