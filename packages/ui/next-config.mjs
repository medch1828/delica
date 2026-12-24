import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

// The project has one .env file, next to the main package.json. Only the addresses are for the apps.
const shared = existsSync(`${ROOT}/.env`) ? parseEnv(readFileSync(`${ROOT}/.env`, 'utf8')) : {};
/** @param {string} name @param {string} fallback */
const address = (name, fallback) => (process.env[name] || shared[name] || fallback).replace(/\/$/, '');

export const API_URL = address('API_URL', 'http://localhost:4000');
export const URLS = {
  marketplace: address('MARKETPLACE_URL', 'http://localhost:3000'),
  kitchen: address('KITCHEN_URL', 'http://localhost:3001'),
  admin: address('ADMIN_URL', 'http://localhost:3002'),
};

// Next writes small inline scripts and styles into each page. Everything else has to come from the app itself.
const POLICY = [
  "default-src 'self'", "script-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline'", "img-src 'self' blob: data:", "media-src 'self' blob:", "font-src 'self' data:",
  "connect-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
].join('; ');

/**
 * The settings that the marketplace, the kitchen and the admin console have in common.
 * @param {keyof typeof URLS} app
 * @param {import('next').NextConfig} [own]
 * @returns {import('next').NextConfig}
 */
export const appConfig = (app, own = {}) => ({
  output: 'standalone',
  outputFileTracingRoot: ROOT,
  transpilePackages: ['@delica/shared', '@delica/ui'],
  poweredByHeader: false,
  // The development button would cover the first tab on a phone. Errors are still shown.
  devIndicators: false,
  // No generated AGENTS.md files in the project.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // Written into the code of the app, so it can link to the others.
  env: {
    APP_URL: URLS[app], API_URL, MARKETPLACE_URL: URLS.marketplace, KITCHEN_URL: URLS.kitchen,
    // "true" shows that this is a public demo, with its sample account.
    DEMO_MODE: process.env.DEMO_MODE || shared.DEMO_MODE || 'false',
    // Vercel refuses requests above 4.5 MB.
    MAX_UPLOAD_MB: process.env.VERCEL ? '4' : '50',
  },
  // The browser only talks to this app, so its sign-in cookies stay first-party. The first part of the address tells the API which app is asking.
  rewrites: async () => [{ source: '/api/:path*', destination: `${API_URL}/${app}/api/:path*` }],
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        { key: 'X-Delica-App', value: app },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ...(process.env.NODE_ENV === 'production' ? [{ key: 'Content-Security-Policy', value: POLICY }] : []),
        { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=()' },
      ],
    },
    { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] },
  ],
  ...own,
});
