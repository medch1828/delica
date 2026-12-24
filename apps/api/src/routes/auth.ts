import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import {
  forgotSchema, loginSchema, normalizePhone, passwordSchema, pinSchema, registerSchema, resetSchema, slugify, verifyLoginSchema, type LoginResult,
} from '@delica/shared';
import { db } from '../db';
import type { User } from '../generated/prisma/client';
import {
  authenticate, checkCodes, checkCredentials, endAllSessions, endSession, hashPassword, refreshSession, sendCode, startSession, useCode,
} from '../lib/auth';
import { checkApp } from '../lib/apps';
import { AppError, invalid, isUniqueError } from '../lib/errors';
import { meView } from '../lib/views';

const findByIdentifier = (identifier: string) => {
  const phone = normalizePhone(identifier);
  return db.user.findFirst({ where: phone ? { phone } : { email: identifier.toLowerCase() } });
};
const loadMe = async (id: string) => meView(await db.user.findUniqueOrThrow({ where: { id }, include: { business: true } }));

/** Bakers may use a 4-digit PIN. Everyone else needs a full password. */
export function checkNewPassword(user: User, value: string, field: string) {
  const schema = user.role === 'owner' && value.length < 8 ? pinSchema : passwordSchema;
  const result = schema.safeParse(value);
  if (!result.success) throw invalid(field, result.error.issues[0]!.message);
}

export const authRoutes: FastifyPluginAsyncZod = async (app) => {
  const strict = { rateLimit: { max: process.env.NODE_ENV === 'test' ? 100_000 : 10, timeWindow: '1 minute' } };

  app.post('/register', { config: strict, schema: { body: registerSchema } }, async (req, reply) => {
    const { password, role, ...profile } = req.body;
    checkApp(req, role);
    const email = 'email' in profile ? profile.email : null;
    const taken = await db.user.findFirst({ where: { OR: [...(email ? [{ email }] : []), ...(profile.phone ? [{ phone: profile.phone }] : [])] } });
    if (taken) {
      const field = email && taken.email === email ? 'email' : 'phone';
      throw new AppError(409, 'ALREADY_REGISTERED', `This ${field} already has an account. Log in instead.`, [{ field, message: `This ${field} already has an account` }]);
    }
    const user = await db.user.create({
      data: {
        ...profile, role, passwordHash: await hashPassword(password),
        ...(role === 'owner' && {
          business: {
            create: {
              name: profile.fullName, wilayaCode: profile.wilayaCode, deliveryWilayas: [profile.wilayaCode],
              slug: `${slugify(profile.fullName)}-${Math.random().toString(36).slice(2, 7)}`,
            },
          },
        }),
      },
    }).catch((error: unknown) => {
      throw isUniqueError(error) ? new AppError(409, 'ALREADY_REGISTERED', 'This account already exists. Log in instead.') : error;
    });
    await startSession(req, reply, user.id);
    return reply.status(201).send(await loadMe(user.id));
  });

  app.post('/login', { config: strict, schema: { body: loginSchema } }, async (req, reply): Promise<LoginResult> => {
    const user = await findByIdentifier(req.body.identifier);
    await checkCredentials(user, req.body.password);
    checkApp(req, user!.role);
    if (user!.role === 'admin' || user!.role === 'lead_admin') {
      const code = await sendCode(req, user!, 'admin_login');
      return { mfa: true, challengeId: code.id, devCode: code.devCode };
    }
    await startSession(req, reply, user!.id);
    return { mfa: false, user: await loadMe(user!.id) };
  });

  app.post('/login/verify', { config: strict, schema: { body: verifyLoginSchema } }, async (req, reply) => {
    checkApp(req, 'admin');
    const userId = await useCode({ id: req.body.challengeId }, 'admin_login', req.body.code);
    await startSession(req, reply, userId);
    return loadMe(userId);
  });

  app.post('/refresh', async (req, reply) => {
    await refreshSession(req, reply);
    return { ok: true };
  });

  app.post('/logout', async (req, reply) => {
    await endSession(req, reply);
    return { ok: true };
  });

  /** Answers null instead of 401 when signed out, so public pages can ask without causing errors. */
  app.get('/me', async (req, reply) => {
    const user = await authenticate(req);
    return reply.type('application/json').send(user ? JSON.stringify(await meView(user)) : 'null');
  });

  app.post('/password/forgot', { config: strict, schema: { body: forgotSchema } }, async (req) => {
    checkCodes(req, 'password_reset');
    const user = await findByIdentifier(req.body.identifier);
    const code = user && user.status !== 'suspended' ? await sendCode(req, user, 'password_reset') : null;
    return { ok: true, devCode: code?.devCode };
  });

  app.post('/password/reset', { config: strict, schema: { body: resetSchema } }, async (req) => {
    const { identifier, code, password } = req.body;
    const user = await findByIdentifier(identifier);
    if (!user) throw invalid('code', 'This code is wrong or has expired');
    checkNewPassword(user, password, 'password');
    await useCode({ userId: user.id }, 'password_reset', code);
    await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(password), failedLogins: 0, lockedUntil: null } });
    await endAllSessions(user.id);
    return { ok: true };
  });
};
