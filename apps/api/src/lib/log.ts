import type { Prisma, Tx } from '../db';

interface Message { type: string; title: string; body?: string; link?: string }

export const notify = (tx: Tx, userIds: string | string[], message: Message) =>
  tx.notification.createMany({ data: [userIds].flat().map((userId) => ({ userId, ...message })) });

interface AuditEntry {
  action: string;
  targetType: string;
  targetId: string;
  targetLabel: string;
  reason: string;
  before?: Prisma.InputJsonObject;
  after?: Prisma.InputJsonObject;
}
export const audit = (tx: Tx, actorId: string | null, entry: AuditEntry) => tx.auditLog.create({ data: { actorId, ...entry } });
