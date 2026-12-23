'use client';
import Link from 'next/link';
import { useState } from 'react';
import { DISPUTE_OUTCOMES, formatDateTime, formatDzd, messageSchema, type DisputeDetail, type DisputeSummary } from '@delica/shared';
import { cn } from './utils';
import { post, useGet, useSend } from './data';
import { useQueryClient } from '@tanstack/react-query';
import { Code, DisputeBadge } from './status';
import { Button, Empty, Fact, Icon, Loaded, Textarea } from './ui';

const ROLE = { customer: 'Customer', owner: 'Bakery', admin: 'Delica team' };
export const MessageLog = ({ messages }: { messages: DisputeDetail['messages'] }) => (
  <ol className="flex flex-col gap-3">
    {messages.map((message) => (
      <li key={message.id} className={cn('max-w-[85%] rounded-control px-4 py-3 text-sm', message.mine ? 'self-end bg-tonal' : 'self-start border border-line/60 bg-page')}>
        <p className="mb-1 text-xs font-semibold text-primary">{message.mine ? 'You' : message.sender} ({ROLE[message.role]}) • {formatDateTime(message.createdAt)}</p><p className="whitespace-pre-line">{message.body}</p>
      </li>
    ))}
  </ol>
);
export function MessageForm({ path, cacheKey }: { path: string; cacheKey: string }) {
  const client = useQueryClient();
  const [body, setBody] = useState('');
  const [error, setError] = useState<string>();
  const send = useSend((text: string) => post<DisputeDetail>(path, { body: text }), { onSuccess: (detail) => { client.setQueryData([cacheKey], detail); setBody(''); } });
  return (
    <form className="flex flex-col gap-3" onSubmit={(event) => {
      event.preventDefault();
      const checked = messageSchema.safeParse({ body });
      if (checked.success) send.mutate(checked.data.body);
      else setError(checked.error.issues[0]!.message);
    }}>
      <Textarea label="Add a message" value={body} error={error} maxLength={1000} onChange={(event) => { setBody(event.target.value); setError(undefined); }} />
      <Button type="submit" icon="send" busy={send.isPending} className="self-end">Send</Button>
    </form>
  );
}

export function DisputeList({ customer }: { customer?: boolean }) {
  const query = useGet<DisputeSummary[]>('/disputes', { every: 30_000 });
  return (
    <Loaded query={query}>
      {(rows) => rows.length ? (
        <ul className="flex flex-col gap-3">{rows.map((row) => (
          <li key={row.id}><Link href={`${customer ? '/account' : ''}/disputes/${row.id}`} className="card flex items-center gap-3 p-4 hover:shadow-md"><span className="min-w-0 flex-1"><span className="mb-1 flex flex-wrap items-center gap-2"><Code>{row.code}</Code><DisputeBadge status={row.status} /></span><b className="block">{row.title}</b><span className="text-sm text-muted">Order #{row.orderCode} • {customer ? row.business : row.customer}</span></span><Icon name="chevron_right" className="text-primary" /></Link></li>
        ))}</ul>
      ) : <Empty icon="gavel" title="No reported problems" className="card">{customer ? 'If something goes wrong with an order, open it and choose “Report a problem”.' : 'When a customer reports a problem, you can answer it here.'}</Empty>}
    </Loaded>
  );
}
export function DisputeView({ id, customer }: { id: string; customer?: boolean }) {
  const path = `/disputes/${id}`;
  const query = useGet<DisputeDetail>(path, { every: 15_000 });
  return (
    <Loaded query={query}>
      {(dispute) => (
        <div className="card flex flex-col gap-5 p-5 sm:p-6">
          <div><p className="mb-1 flex flex-wrap items-center gap-2"><Code>{dispute.code}</Code><DisputeBadge status={dispute.status} /></p><h1 className="text-2xl font-bold">{dispute.title}</h1></div>
          <dl className="grid grid-cols-2 gap-4 border-y border-line/40 py-4 text-sm sm:grid-cols-3">
            <Fact label="Order">{customer ? <Link href={`/orders/${dispute.orderId}`} className="text-primary underline underline-offset-4">#{dispute.orderCode}</Link> : `#${dispute.orderCode}`}</Fact>
            <Fact label={customer ? 'Bakery' : 'Customer'}>{customer ? dispute.business : dispute.customer}</Fact><Fact label="Amount claimed">{dispute.claimedAmount ? formatDzd(dispute.claimedAmount) : 'None'}</Fact>
          </dl>
          {dispute.outcome && <div className="rounded-control bg-success p-4 text-sm text-on-success"><b className="block">Decision: {DISPUTE_OUTCOMES[dispute.outcome]}{dispute.refundAmount ? ` (${formatDzd(dispute.refundAmount)})` : ''}</b>{dispute.decisionReason}{dispute.refundAmount ? <p className="mt-1">The bakery pays this back to the customer directly.</p> : null}</div>}
          <MessageLog messages={dispute.messages} />
          {dispute.status === 'resolved' ? <p className="flex items-center gap-2 text-sm text-muted"><Icon name="lock" className="size-4" />This case is closed.</p> : <><p className="text-sm text-muted">Our team decides by {formatDateTime(dispute.slaDueAt)} if you cannot agree.</p><MessageForm path={`${path}/messages`} cacheKey={path} /></>}
        </div>
      )}
    </Loaded>
  );
}
