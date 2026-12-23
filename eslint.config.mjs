import nextVitals from 'eslint-config-next/core-web-vitals';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

const APPS = ['apps/marketplace/', 'apps/kitchen/', 'apps/admin/'];

export default defineConfig([
  globalIgnores(['**/.next/**', '**/dist/**', '**/generated/**', '**/.data/**', '**/uploads/**', '**/next-env.d.ts', 'apps/*/public/**']),
  { files: ['**/*.{ts,tsx,mjs,js}'], extends: [tseslint.configs.recommended] },
  { files: ['apps/{marketplace,kitchen,admin}/**/*.{ts,tsx}', 'packages/ui/**/*.{ts,tsx}'], extends: [nextVitals], settings: { next: { rootDir: APPS }, react: { version: '19' } } },
  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true }],
      eqeqeq: 'error',
    },
  },
]);
