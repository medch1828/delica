/**
 * npm run db:seed              reference data, plus sample data when the database is empty (in production only with DEMO_MODE=true)
 * npm run db:seed -- --reset   deletes everything first (never in production)
 * Set ADMIN_EMAIL and ADMIN_PASSWORD to create the first lead admin of a real installation.
 */
import { passwordSchema } from '@delica/shared';
import { db } from '../src/db';
import { env, isProduction } from '../src/env';
import { hashPassword } from '../src/lib/auth';
import { seedReference } from './reference';
import { seedSampleData } from './sample';

if (process.argv.includes('--reset')) {
  if (isProduction) throw new Error('--reset is refused when NODE_ENV=production.');
  await db.$executeRaw`TRUNCATE users, wilayas, categories, announcements, audit_log, orders, businesses, media RESTART IDENTITY CASCADE`;
  for (const [sequence, start] of [['orders', 5001], ['users', 9001], ['businesses', 3001], ['disputes', 1001], ['reviews', 1001]] as const) {
    await db.$executeRawUnsafe(`ALTER SEQUENCE "${sequence}_number_seq" RESTART WITH ${start}`);
  }
}

await seedReference(db);
const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password } = process.env;
if (email && password && !(await db.user.count({ where: { role: 'lead_admin' } }))) {
  const checked = passwordSchema.parse(password);
  await db.user.create({ data: { role: 'lead_admin', fullName: 'Lead Admin', email: email.toLowerCase(), passwordHash: await hashPassword(checked) } });
  console.log('Created the first lead admin.');
}
if (isProduction && !env.DEMO_MODE) {
  console.log('Reference data is ready. Sample data is only added in production with DEMO_MODE=true.');
} else if (await db.user.count({ where: { role: 'customer' } })) {
  console.log('Sample data is already there. Use "npm run db:seed -- --reset" to start again.');
} else {
  await seedSampleData(db);
  console.log(`Sample data is ready. Sign in with:
  Customer  amira@delica.test   Delica2026!
  Baker     0550 00 00 01       PIN 2580
  Admin     admin@delica.test   Delica2026!  (the 6-digit code is printed in the API log)`);
}
await db.$disconnect();
