import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import files from '@fastify/static';
import swagger from '@fastify/swagger';
import Fastify, { type FastifyError } from 'fastify';
import {
  hasZodFastifySchemaValidationErrors, jsonSchemaTransform, serializerCompiler, validatorCompiler, type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import { mkdirSync } from 'node:fs';
import type { Problem } from '@delica/shared';
import { db } from './db';
import { ORIGINS, env, isProduction } from './env';
import { appOf, readApp } from './lib/apps';
import { AppError } from './lib/errors';
import { MAX_UPLOAD } from './lib/media';
import { adminRoutes } from './routes/admin';
import { authRoutes } from './routes/auth';
import { bakerRoutes } from './routes/baker';
import { customerRoutes } from './routes/customer';
import { publicRoutes } from './routes/public';
import { sharedRoutes } from './routes/shared';

const TITLES: Record<number, string> = {
  400: 'Bad request', 401: 'Sign in required', 403: 'Not allowed', 404: 'Not found', 409: 'Conflict', 413: 'Too large',
  415: 'Unsupported file', 422: 'Cannot be done', 423: 'Locked', 429: 'Too many requests', 500: 'Server error', 503: 'Unavailable',
};

export async function buildApp() {
  const app = Fastify({
    logger: env.NODE_ENV === 'test' ? false : { level: 'info', redact: ['req.headers.cookie', 'req.headers.authorization'] },
    // The website forwards requests, so the visitor's address is in X-Forwarded-For. Only private addresses may set it.
    trustProxy: ['loopback', 'linklocal', 'uniquelocal'],
    bodyLimit: 512 * 1024,
    rewriteUrl: readApp,
  }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  mkdirSync(env.UPLOAD_DIR, { recursive: true });
  await app.register(helmet);
  await app.register(cors, { origin: Object.values(ORIGINS), credentials: true });
  await app.register(cookie);
  await app.register(multipart, { limits: { fileSize: MAX_UPLOAD, files: 1, fields: 2 } });
  await app.register(files, { root: env.UPLOAD_DIR, serve: false });
  await app.register(rateLimit, {
    max: env.NODE_ENV === 'test' ? 100_000 : 300, timeWindow: '1 minute',
    errorResponseBuilder: (_req, context) => new AppError(429, 'RATE_LIMITED', `Too many requests. Try again in ${context.after}.`),
  });
  if (!isProduction) {
    await app.register(swagger, { openapi: { info: { title: 'Delica API', version: '1.0.0' } }, transform: jsonSchemaTransform });
    app.get('/openapi.json', { schema: { hide: true } }, () => app.swagger());
  }

  // Cookies are sent by the browser on their own, so writes must come from the app they belong to.
  app.addHook('onRequest', async (req) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return;
    if (req.headers.origin && req.headers.origin !== ORIGINS[appOf(req)]) throw new AppError(403, 'FORBIDDEN_ORIGIN', 'This request came from another website.');
  });

  app.setErrorHandler((error: FastifyError | AppError, req, reply) => {
    const problem = (status: number, code: string, detail: string, errors?: Problem['errors']) => {
      const body: Problem = { type: 'about:blank', title: TITLES[status] ?? 'Error', status, code, detail, ...(errors && { errors }) };
      return reply.status(status).type('application/problem+json').send(body);
    };
    if (error instanceof AppError) return problem(error.status, error.code, error.message, error.errors);
    if (hasZodFastifySchemaValidationErrors(error)) {
      const errors = error.validation.map((issue) => ({ field: issue.instancePath.slice(1).replaceAll('/', '.'), message: issue.message ?? 'Invalid value' }));
      return problem(400, 'VALIDATION_FAILED', errors[0]?.message ?? 'Check the highlighted fields.', errors);
    }
    const status = (error as FastifyError).statusCode ?? 500;
    if (status >= 500) {
      req.log.error(error);
      return problem(500, 'INTERNAL', 'Something went wrong on our side. Please try again.');
    }
    return problem(status, status === 413 ? 'FILE_TOO_LARGE' : 'BAD_REQUEST', status === 413 ? 'This file is too large.' : error.message);
  });
  app.setNotFoundHandler(() => { throw new AppError(404, 'NOT_FOUND', 'This address does not exist.'); });

  app.get('/health', { schema: { hide: true } }, async () => {
    await db.$queryRaw`SELECT 1`;
    return { ok: true };
  });
  await app.register(async (api) => {
    await api.register(authRoutes, { prefix: '/auth' });
    await api.register(publicRoutes);
    await api.register(sharedRoutes);
    await api.register(customerRoutes);
    await api.register(bakerRoutes, { prefix: '/baker' });
    await api.register(adminRoutes, { prefix: '/admin' });
  }, { prefix: '/api/v1' });
  return app;
}
