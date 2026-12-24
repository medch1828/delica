import { resolve } from 'node:path';
import { config } from 'dotenv';
import { z } from 'zod';
import type { AppName } from '@delica/shared';

config({ path: ['.env', '../../.env'], quiet: true });

const origin = z.url().transform((value) => new URL(value).origin);
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().startsWith('postgres'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET needs at least 32 characters'),
  MARKETPLACE_URL: origin,
  KITCHEN_URL: origin,
  ADMIN_URL: origin,
  API_PORT: z.coerce.number().default(4000),
  UPLOAD_DIR: z.string().default('./uploads').transform((value) => resolve(value)),
  EXPOSE_DEV_CODES: z.stringbool().default(false),
  /** A public demo: sample data in production, and sample accounts that everyone shares. See lib/demo.ts. */
  DEMO_MODE: z.stringbool().default(false),
  /** The marketplace proves with this key that it may say which visitor it asks for. */
  INTERNAL_KEY: z.string().min(32).optional().or(z.literal('').transform(() => undefined)),
  /** Set by Vercel. */
  VERCEL: z.stringbool().default(false),
  BLOB_STORE_ID: z.string().optional(),
  BLOB_READ_WRITE_TOKEN: z.string().optional(),
  /** Receives { channel, to, message } for every one-time code. Connect it to an SMS or email provider. */
  CODE_WEBHOOK_URL: z.url().optional().or(z.literal('').transform(() => undefined)),
}).superRefine((env, ctx) => {
  if (env.NODE_ENV !== 'production') return;
  if (env.EXPOSE_DEV_CODES) ctx.addIssue({ code: 'custom', message: 'EXPOSE_DEV_CODES must be false in production' });
  if (env.JWT_SECRET.startsWith('change-me')) ctx.addIssue({ code: 'custom', message: 'Set a real JWT_SECRET in production' });
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error(`The API cannot start. Check your .env file:\n${z.prettifyError(parsed.error)}`);
  process.exit(1);
}
export const env = parsed.data;
/** The address of each app, as the browser sees it. */
export const ORIGINS: Record<AppName, string> = { marketplace: env.MARKETPLACE_URL, kitchen: env.KITCHEN_URL, admin: env.ADMIN_URL };
export const isProduction = env.NODE_ENV === 'production';
