import { tmpdir } from 'node:os';
import { join } from 'node:path';

Object.assign(process.env, {
  NODE_ENV: 'test',
  DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgresql://delica:delica@localhost:5434/delica_test',
  JWT_SECRET: 'test-secret-that-is-long-enough-for-the-api',
  MARKETPLACE_URL: 'http://localhost:3000',
  KITCHEN_URL: 'http://localhost:3001',
  ADMIN_URL: 'http://localhost:3002',
  UPLOAD_DIR: join(tmpdir(), 'delica-test-uploads'),
  EXPOSE_DEV_CODES: 'true',
});
