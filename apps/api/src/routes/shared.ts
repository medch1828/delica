import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import {
  changePasswordSchema, messageSchema, pageSchema, reportSchema, settingsSchema, updateMeSchema, type NotificationView,
} from '@delica/shared';
import { db, transaction, type Prisma } from '../db';
import { authenticate, checkCredentials, endAllSessions, hashPassword, requireRole, startSession } from '../lib/auth';
import { keepShared } from '../lib/demo';
import { AppError, conflict, forbidden, invalid, isUniqueError, notFound } from '../lib/errors';
import { paginate } from '../lib/http';
import { notify } from '../lib/log';
import { mediaView, saveUpload } from '../lib/media';
import { sendStored } from '../lib/storage';
import { disputeDetail, disputeInclude, disputeSummary, meView } from '../lib/views';
import { checkNewPassword } from './auth';

export const idParams = z.object({ id: z.uuid() });

/** Used by customers and bakers alike. */
export const sharedRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get('/files/:id', { schema: { params: idParams } }, async (req, reply) => {
    const media = await db.media.findUnique({ where: { id: req.params.id } });
    if (media?.isPrivate) {
      const user = await authenticate(req);
      if (!user || (user.id !== media.ownerId && user.role !== 'admin' && user.role !== 'lead_admin')) throw notFound('This file');
    }
    if (!media) throw notFound('This file');
    reply.type(media.mime);
    if (!media.isPrivate) reply.header('cache-control', 'public, max-age=31536000, immutable');
    return sendStored(req, reply, media.key);
  });

  await app.register(async (secured: typeof app) => {
    secured.addHook('onRequest', requireRole());

    secured.post('/uploads', {
      config: { rateLimit: { max: process.env.NODE_ENV === 'test' ? 100_000 : 40, timeWindow: '1 hour' } },
      schema: { querystring: z.object({ private: z.stringbool().default(false) }) },
    }, async (req, reply) => {
      const file = await req.file();
      if (!file) throw invalid('file', 'Choose a file');
      const media = await saveUpload(req.user.id, file.filename, await file.toBuffer(), req.query.private);
      return reply.status(201).send(mediaView(media));
    });

    secured.patch('/me', { schema: { body: updateMeSchema } }, async (req) => {
      const { settings, ...profile } = req.body;
      if (profile.phone !== undefined || profile.email !== undefined) keepShared(req.user);
      if (req.user.role === 'owner' && profile.phone === null) throw invalid('phone', 'You sign in with this number, so it cannot be empty');
      if (req.user.role !== 'owner' && profile.email === null) throw invalid('email', 'You sign in with this email, so it cannot be empty');
      const user = await db.user.update({
        where: { id: req.user.id }, include: { business: true },
        data: { ...profile, ...(settings && { settings: { ...(req.user.settings as object), ...settingsSchema.partial().parse(settings) } }) },
      }).catch((error: unknown) => {
        throw isUniqueError(error) ? conflict('ALREADY_REGISTERED', 'Another account already uses this email or phone.') : error;
      });
      return meView(user);
    });

    secured.post('/me/password', { schema: { body: changePasswordSchema } }, async (req, reply) => {
      keepShared(req.user);
      await checkCredentials(req.user, req.body.current).catch((error: unknown) => {
        throw error instanceof AppError && error.code === 'INVALID_CREDENTIALS' ? invalid('current', 'This is not your current password') : error;
      });
      checkNewPassword(req.user, req.body.next, 'next');
      await db.user.update({ where: { id: req.user.id }, data: { passwordHash: await hashPassword(req.body.next) } });
      await endAllSessions(req.user.id);
      await startSession(req, reply, req.user.id);
      return { ok: true };
    });

    secured.get('/notifications', { schema: { querystring: pageSchema } }, (req) => {
      const where = { userId: req.user.id };
      return paginate(
        req.query,
        (page) => db.notification.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...page }),
        () => db.notification.count({ where }),
        (n): NotificationView => ({ id: n.id, type: n.type, title: n.title, body: n.body, link: n.link, read: Boolean(n.readAt), createdAt: n.createdAt.toISOString() }),
      );
    });
    secured.post('/notifications/read', { schema: { body: z.object({ id: z.uuid().optional() }) } }, async (req) => {
      await db.notification.updateMany({ where: { userId: req.user.id, readAt: null, ...(req.body.id && { id: req.body.id }) }, data: { readAt: new Date() } });
      return { ok: true };
    });

    secured.post('/reports', { schema: { body: reportSchema } }, async (req, reply) => {
      const { target, targetId, reason, details } = req.body;
      const base = { reporterId: req.user.id, reason, details };
      const open = await db.contentReport.findFirst({
        where: { reporterId: req.user.id, status: 'queued', ...(target === 'review' ? { reviewId: targetId } : { postId: targetId }) },
      });
      if (open) throw conflict('ALREADY_REPORTED', 'You already reported this. Our team is reviewing it.');
      if (target === 'review') {
        const review = await db.review.findFirst({ where: { id: targetId, visibility: 'public' } });
        if (!review) throw notFound('This review');
        await db.contentReport.create({ data: { ...base, target: review.photos.length ? 'moment' : 'review', reviewId: review.id } });
      } else {
        const post = await db.portfolioPost.findFirst({ where: { id: targetId, visibility: 'public' } });
        if (!post) throw notFound('This photo');
        await db.contentReport.create({ data: { ...base, target: 'portfolio_photo', postId: post.id } });
      }
      return reply.status(201).send({ ok: true });
    });

    // Disputes: the customer who opened it and the bakery concerned can read and write.
    const mine = (user: { id: string; role: string }): Prisma.DisputeWhereInput =>
      user.role === 'customer' ? { openedById: user.id } : { allocation: { business: { ownerId: user.id } } };

    secured.get('/disputes', async (req) => {
      const rows = await db.dispute.findMany({ where: mine(req.user), include: disputeInclude, orderBy: { createdAt: 'desc' }, take: 50 });
      return rows.map(disputeSummary);
    });
    secured.get('/disputes/:id', { schema: { params: idParams } }, async (req) => {
      const row = await db.dispute.findFirst({ where: { id: req.params.id, ...mine(req.user) } });
      if (!row) throw notFound('This case');
      return disputeDetail(row.id, req.user.id);
    });
    secured.post('/disputes/:id/messages', { schema: { params: idParams, body: messageSchema } }, async (req) => {
      const row = await db.dispute.findFirst({ where: { id: req.params.id, ...mine(req.user) }, include: { allocation: { include: { business: true } } } });
      if (!row) throw notFound('This case');
      if (row.status === 'resolved') throw forbidden('This case is closed.');
      await transaction(async (tx) => {
        await tx.disputeMessage.create({ data: { disputeId: row.id, senderId: req.user.id, body: req.body.body } });
        if (row.status === 'open') await tx.dispute.update({ where: { id: row.id }, data: { status: 'under_review' } });
        const toCustomer = req.user.id !== row.openedById;
        await notify(tx, toCustomer ? row.openedById : row.allocation.business.ownerId, {
          type: 'dispute', title: `New message: ${row.title}`, body: req.body.body.slice(0, 140), link: `${toCustomer ? '/account' : ''}/disputes/${row.id}`,
        });
      });
      return disputeDetail(row.id, req.user.id);
    });
  });
};
