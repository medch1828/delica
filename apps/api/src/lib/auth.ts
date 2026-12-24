import { createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { SignJWT, jwtVerify } from 'jose';
import type { Role } from '@delica/shared';
import { db } from '../db';
import type { Business, CodePurpose, User } from '../generated/prisma/client';
import { ORIGINS, env, isProduction } from '../env';
import { appOf, cookieNames } from './apps';
import { isShared } from './demo';
import { AppError, forbidden } from './errors';

export type AuthUser = User & { business: Business | null };
declare module 'fastify' {
  interface FastifyRequest { user: AuthUser }
}

const MINUTE = 60_000;
const ACCESS_MS = 10 * MINUTE;
const REFRESH_MS = 30 * 24 * 60 * MINUTE;
const LOCK_AFTER = 5;
const LOCK_MS = 15 * MINUTE;
/** Two tabs may refresh at the same moment. Within this window the older token is not treated as stolen. */
const ROTATION_GRACE_MS = 30_000;
const AUTH_PATH = '/api/v1/auth';
const secret = new TextEncoder().encode(env.JWT_SECRET);
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const cookieBase = (req: FastifyRequest) => ({ httpOnly: true, sameSite: 'lax', secure: ORIGINS[appOf(req)].startsWith('https:') }) as const;

export const hashPassword = (value: string) => hash(value);
const dummyHash = hash(randomUUID());

/** Checks a password or PIN, and locks the account for 15 minutes after 5 wrong tries. */
export async function checkCredentials(user: User | null, password: string) {
  const wrong = new AppError(401, 'INVALID_CREDENTIALS', 'The details you entered are not correct.');
  if (!user) {
    await verify(await dummyHash, password);
    throw wrong;
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    const minutes = Math.ceil((user.lockedUntil.getTime() - Date.now()) / MINUTE);
    throw new AppError(423, 'ACCOUNT_LOCKED', `Too many wrong tries. Try again in ${minutes} min, or reset it with a code.`);
  }
  if (!(await verify(user.passwordHash, password))) {
    if (isShared(user)) throw wrong;
    const { failedLogins } = await db.user.update({
      where: { id: user.id }, data: { failedLogins: { increment: 1 } }, select: { failedLogins: true },
    });
    if (failedLogins >= LOCK_AFTER) {
      await db.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MS) } });
    }
    throw wrong;
  }
  if (user.status === 'suspended') throw new AppError(403, 'ACCOUNT_SUSPENDED', 'This account is suspended. Contact Delica support.');
  if (user.failedLogins || user.lockedUntil) {
    await db.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
  }
}

async function setAccessCookie(req: FastifyRequest, reply: FastifyReply, userId: string) {
  const token = await new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject(userId).setIssuedAt()
    .setExpirationTime(new Date(Date.now() + ACCESS_MS)).sign(secret);
  reply.setCookie(cookieNames(req).access, token, { ...cookieBase(req), path: '/api', maxAge: ACCESS_MS / 1000 });
}

export async function startSession(req: FastifyRequest, reply: FastifyReply, userId: string, familyId: string = randomUUID()) {
  const token = randomBytes(32).toString('base64url');
  await db.session.create({
    data: {
      userId, familyId, refreshHash: sha256(token), expiresAt: new Date(Date.now() + REFRESH_MS),
      userAgent: req.headers['user-agent']?.slice(0, 200) ?? null,
    },
  });
  await setAccessCookie(req, reply, userId);
  reply.setCookie(cookieNames(req).refresh, token, { ...cookieBase(req), path: AUTH_PATH, maxAge: REFRESH_MS / 1000 });
}

function clearCookies(req: FastifyRequest, reply: FastifyReply) {
  reply.clearCookie(cookieNames(req).access, { ...cookieBase(req), path: '/api' });
  reply.clearCookie(cookieNames(req).refresh, { ...cookieBase(req), path: AUTH_PATH });
}

const signedOut = () => new AppError(401, 'UNAUTHENTICATED', 'Sign in to continue.');

export async function refreshSession(req: FastifyRequest, reply: FastifyReply) {
  const token = req.cookies[cookieNames(req).refresh];
  const session = token && (await db.session.findUnique({ where: { refreshHash: sha256(token) }, include: { user: true } }));
  if (!session || session.revokedAt || session.expiresAt < new Date() || session.user.status === 'suspended') {
    clearCookies(req, reply);
    throw signedOut();
  }
  // Claimed in one statement, so only one of two simultaneous refreshes rotates the token.
  const claimed = await db.session.updateMany({ where: { id: session.id, rotatedAt: null }, data: { rotatedAt: new Date() } });
  if (claimed.count) return startSession(req, reply, session.userId, session.familyId);
  const { rotatedAt } = await db.session.findUniqueOrThrow({ where: { id: session.id }, select: { rotatedAt: true } });
  if (rotatedAt && Date.now() - rotatedAt.getTime() < ROTATION_GRACE_MS) return setAccessCookie(req, reply, session.userId);
  // An old token came back: someone copied it. End every session that descends from it.
  await db.session.updateMany({ where: { familyId: session.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
  clearCookies(req, reply);
  throw signedOut();
}

export async function endSession(req: FastifyRequest, reply: FastifyReply) {
  const token = req.cookies[cookieNames(req).refresh];
  const session = token && (await db.session.findUnique({ where: { refreshHash: sha256(token) } }));
  if (session) await db.session.updateMany({ where: { familyId: session.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
  clearCookies(req, reply);
}

export const endAllSessions = (userId: string) =>
  db.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });

/** Loads the signed-in user. The database is read every time, so a suspension takes effect at once. */
export async function authenticate(req: FastifyRequest): Promise<AuthUser | null> {
  const token = req.cookies[cookieNames(req).access];
  if (!token) return null;
  const payload = await jwtVerify(token, secret, { algorithms: ['HS256'] }).then((r) => r.payload, () => null);
  if (!payload?.sub) return null;
  const user = await db.user.findUnique({ where: { id: payload.sub }, include: { business: true } });
  return user && user.status !== 'suspended' ? user : null;
}

export const requireRole = (...roles: Role[]) => async (req: FastifyRequest) => {
  const user = await authenticate(req);
  if (!user) throw signedOut();
  if (roles.length && !roles.includes(user.role)) throw forbidden();
  req.user = user;
};

// One-time codes
const CODE_MS = 10 * MINUTE;
const codeHash = (userId: string, code: string) => createHmac('sha256', secret).update(`${userId}:${code}`).digest('hex');

/** A demo sends no messages. It shows the sign-in code after the right password, but a reset code would open any account to everyone. */
const isShown = (purpose: CodePurpose) => env.EXPOSE_DEV_CODES || (env.DEMO_MODE && !env.CODE_WEBHOOK_URL && purpose === 'admin_login');

/** Call this before looking for an account, so the answer does not tell whether it exists. */
export function checkCodes(req: FastifyRequest, purpose: CodePurpose) {
  if (!isProduction || env.CODE_WEBHOOK_URL || isShown(purpose)) return;
  if (env.DEMO_MODE) throw new AppError(503, 'CODES_UNAVAILABLE', 'This is a demo that sends no messages, so a password cannot be reset here.');
  req.log.error('CODE_WEBHOOK_URL is not set, so one-time codes cannot be delivered.');
  throw new AppError(503, 'CODES_UNAVAILABLE', 'We cannot send codes right now. Please contact Delica support.');
}

export async function sendCode(req: FastifyRequest, user: User, purpose: CodePurpose) {
  checkCodes(req, purpose);
  const recent = await db.verificationCode.count({ where: { userId: user.id, purpose, createdAt: { gt: new Date(Date.now() - 60 * MINUTE) } } });
  if (recent >= 5 && !isShared(user)) throw new AppError(429, 'RATE_LIMITED', 'Too many codes requested. Try again in an hour.');
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const row = await db.verificationCode.create({
    data: { userId: user.id, purpose, codeHash: codeHash(user.id, code), expiresAt: new Date(Date.now() + CODE_MS) },
  });
  if (env.CODE_WEBHOOK_URL) {
    const sent = await fetch(env.CODE_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        channel: user.phone && !user.email ? 'sms' : 'email', to: user.email ?? user.phone,
        message: `Your Delica code is ${code}. It expires in 10 minutes.`,
      }),
      signal: AbortSignal.timeout(10_000),
    }).then((r) => r.ok, () => false);
    if (!sent) throw new AppError(503, 'CODES_UNAVAILABLE', 'We could not send the code. Try again in a moment.');
  } else if (!isProduction) {
    req.log.info(`One-time code for ${user.role} ${user.number} (${purpose}): ${code}`);
  }
  return { id: row.id, devCode: isShown(purpose) ? code : undefined };
}

export async function useCode(where: { id: string } | { userId: string }, purpose: CodePurpose, code: string) {
  const wrong = new AppError(400, 'INVALID_CODE', 'This code is wrong or has expired.', [{ field: 'code', message: 'This code is wrong or has expired' }]);
  const row = await db.verificationCode.findFirst({ where: { ...where, purpose, consumedAt: null }, orderBy: { createdAt: 'desc' } });
  if (!row || row.expiresAt < new Date()) throw wrong;
  // Counted before comparing, so parallel guesses cannot get extra tries.
  const { attempts } = await db.verificationCode.update({ where: { id: row.id }, data: { attempts: { increment: 1 } } });
  if (attempts > 5 || !timingSafeEqual(Buffer.from(row.codeHash), Buffer.from(codeHash(row.userId, code)))) throw wrong;
  const used = await db.verificationCode.updateMany({ where: { id: row.id, consumedAt: null }, data: { consumedAt: new Date() } });
  if (!used.count) throw wrong;
  return row.userId;
}
