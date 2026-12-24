import type { User } from '../generated/prisma/client';
import { env } from '../env';
import { AppError } from './errors';

/** The sample accounts from the README. Their passwords are public. */
const SHARED = ['admin@delica.test', 'amira@delica.test', '+213550000001'];

/** In a public demo everyone signs in with these accounts, so no visitor may shut the next one out. */
export const isShared = (user: Pick<User, 'email' | 'phone'>) => env.DEMO_MODE && SHARED.some((id) => id === user.email || id === user.phone);

export function keepShared(user: Pick<User, 'email' | 'phone'>) {
  if (isShared(user)) throw new AppError(403, 'DEMO_ACCOUNT', 'Everyone uses this sample account in the demo, so this cannot be changed.');
}
