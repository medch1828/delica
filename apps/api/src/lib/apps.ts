import type { IncomingMessage } from 'node:http';
import type { FastifyRequest } from 'fastify';
import { APPS, appOfRole, type AppName, type Role } from '@delica/shared';
import { ORIGINS } from '../env';
import { AppError } from './errors';

const HEADER = 'x-delica-app';

/**
 * Each app forwards its requests to its own address, such as /kitchen/api/v1/orders. This notes which app is asking and removes that part.
 * It only decides which sign-in is read. What someone may do always depends on their account.
 */
export function readApp(req: IncomingMessage) {
  const [, app, rest] = /^\/(marketplace|kitchen|admin)(\/api\/.*)$/.exec(req.url!) ?? [];
  req.headers[HEADER] = app ?? 'marketplace';
  return rest ?? req.url!;
}
export const appOf = (req: FastifyRequest) => req.headers[HEADER] as AppName;

/** Browsers share cookies between the ports of one computer, so every app needs its own names. */
export const cookieNames = (req: FastifyRequest) => ({ access: `delica_${appOf(req)}_access`, refresh: `delica_${appOf(req)}_refresh` });

const KIND: Record<AppName, string> = { marketplace: 'a customer account', kitchen: 'a bakery account', admin: 'an admin account' };
export function checkApp(req: FastifyRequest, role: Role) {
  const own = appOfRole(role);
  if (own !== appOf(req)) throw new AppError(403, 'WRONG_APP', `This is ${KIND[own]}. Sign in to ${APPS[own]} instead: ${ORIGINS[own]}`);
}
