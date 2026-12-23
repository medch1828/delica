'use client';
import Link from 'next/link';
import { useState } from 'react';
import {
  DISPUTE_OUTCOMES, DISPUTE_STATUSES, ORDER_STAGES, decisionSchema, formatDate, formatDateTime, formatDzd, formatNumber, interveneSchema, isActive, isUrgent, keysOf, timeAgo, timeLeft,
  type AdminCounts, type AdminMatchingRun, type AdminReport, type DisputeDetail, type DisputeSummary, type OrderDetail, type OrderStage, type OrderSummary,
} from '@delica/shared';
import { MessageForm, MessageLog } from '@delica/ui/disputes';
import { DisputeBadge, OfferBadge, StageBadge } from '@delica/ui/status';
import { Badge, Button, ButtonLink, Dialog, Empty, Icon, Input, Loaded, LoadedPages, LoadingRows, Photo, ReasonDialog, Select, Textarea } from '@delica/ui';
import { post, useGet, usePages, useSend } from '@delica/ui/data';
import { useForm } from '@delica/ui/form';
import { cn } from '@delica/ui/utils';
import { Info, Label, Mono, Panel, Split, Table, Tabs, Td, useAct, useFilters } from './ui';

const listPath = (path: string, values: Record<string, string>) => `${path}?${new URLSearchParams(Object.entries(values).filter(([, value]) => value))}`;
const NARROW = 'xl:grid-cols-[minmax(0,1fr)_minmax(0,1.42fr)]';

/* ---------- Orders ---------- */
const STEPS = ['Submission', 'AI Matching', 'Proposed Allocation', 'Accept / Decline', 'Samples Sent', 'Customer Approval', 'Production', 'Delivery', 'Completion'];
/** The step an order is on now. Earlier steps are done. */
const STEP: Record<OrderStage, number> = { matching: 1, awaiting_bakeries: 3, sampling: 4, approval: 5, production: 6, delivery: 7, completed: 9, cancelled: -1 };

function Timeline({ stage }: { stage: OrderStage }) {
  const now = STEP[stage];
  return (
    <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {STEPS.map((step, i) => (
        <li key={step} aria-current={i === now ? 'step' : undefined} className={cn('flex min-h-13 items-center gap-2 rounded-field px-3 py-2 text-2sm', i < now ? 'bg-success text-on-success' : i === now ? 'bg-warning font-semibold text-on-warning' : 'bg-tonal text-muted')}>
          <Icon name={i < now ? 'check_circle' : i === now ? 'schedule' : 'radio_button_unchecked'} className="size-4" />{i + 1}. {step}{i === now && ' (Active)'}{i < now && <span className="sr-only">, done</span>}
        </li>
      ))}
    </ol>
  );
}
function InterveneDialog({ order, onClose }: { order: OrderDetail; onClose: () => void }) {
  const act = useAct();
  const shares = order.allocations.filter((a) => isActive(a) && a.productionStatus === 'not_started');
  const sources = [...(order.missing > 0 ? [['', `Not assigned yet (${formatNumber(order.missing)} ${order.unit})`]] : []), ...shares.map((a) => [a.id, `${a.business.name} (${formatNumber(a.quantity)} ${order.unit})`])];
  const [from, setFrom] = useState(sources[0]?.[0] ?? '');
  const [to, setTo] = useState(order.backups[0]?.businessId ?? '');
  const most = from ? shares.find((a) => a.id === from)?.quantity ?? 0 : order.missing;
  const room = order.backups.find((b) => b.businessId === to)?.available ?? 0;
  const [quantity, setQuantity] = useState(String(Math.min(most, room) || ''));
  const [error, setError] = useState<string>();
  if (!sources.length || !order.backups.length) {
    return <Dialog title="Nothing to reassign" onClose={onClose}><p className="text-sm text-muted">{sources.length ? 'No other bakery with this speciality has free capacity before the deadline.' : 'Every bakery of this order has started baking, so shares can no longer move.'}</p><Button onClick={onClose}>Close</Button></Dialog>;
  }
  const submit = async (reason: string) => {
    const body = interveneSchema.safeParse({ reallocations: [{ fromAllocationId: from || null, toBusinessId: to, quantity }], reason });
    if (!body.success) { setError(body.error.issues[0]!.message); throw new Error('Check the quantity.'); }
    setError(undefined);
    await act(`/admin/orders/${order.id}/intervene`, body.data, 'Order reassigned. The new bakery has to accept.');
  };
  return (
    <ReasonDialog title={`Reassign #${order.code}`} action="Reassign" onClose={onClose} onSubmit={submit}>
      <Select label="Move from" value={from} options={sources} onChange={(event) => { setFrom(event.target.value); const next = event.target.value ? shares.find((a) => a.id === event.target.value)?.quantity ?? 0 : order.missing; setQuantity(String(Math.min(next, room))); }} />
      <Select label="To this bakery" value={to} options={order.backups.map((b) => [b.businessId, `${b.name}, ${b.wilaya} (${formatNumber(b.available)} free)`])} onChange={(event) => { setTo(event.target.value); setQuantity(String(Math.min(most, order.backups.find((b) => b.businessId === event.target.value)?.available ?? 0))); }} />
      <Input label={`Quantity (up to ${formatNumber(Math.min(most, room))})`} type="number" min={1} max={Math.min(most, room)} value={quantity} error={error} onChange={(event) => setQuantity(event.target.value)} />
      <p className="text-2sm text-muted">The price for the customer stays the same.</p>
    </ReasonDialog>
  );
}
function OrderCard({ id }: { id: string }) {
  const { get, set } = useFilters();
  const query = useGet<OrderDetail>(`/admin/orders/${id}`, { every: 30_000 });
  return (
    <Loaded query={query} loading={<LoadingRows rows={1} className="h-[480px]" />}>
      {(o) => {
        const active = o.allocations.filter(isActive);
        const sum = active.reduce((total, a) => total + a.quantity, 0);
        const closed = ['delivery', 'completed', 'cancelled'].includes(o.stage);
        return (
          <section className="card p-5">
            <div className="flex items-start justify-between gap-3 border-b border-line pb-4"><div><h2 className="text-lg font-semibold">Order #{o.code}</h2><p className="text-2sm text-muted">{formatNumber(o.quantity)} {o.item} • {o.fulfilment === 'delivery' ? 'Delivery' : 'Pickup'}: {formatDate(o.deadlineAt)} ({o.wilaya}) • Total: {formatDzd(o.total)}</p><p className="mt-1 text-2sm">Customer: {o.customer}</p></div>{!closed && <Button size="sm" onClick={() => set({ intervene: '1', id })}>Intervene</Button>}</div>
            {o.flag === 'capacity_alert' && o.stage !== 'cancelled' && <p role="alert" className="mt-4 flex gap-2 rounded-field bg-danger p-3 text-2sm font-medium text-on-danger"><Icon name="error" />{formatNumber(o.missing)} {o.unit} have no bakery. Choose one with Intervene.</p>}
            <div className="mt-4 mb-2 flex items-center justify-between"><Label>Order lifecycle timeline</Label>{o.stage === 'cancelled' && <StageBadge stage="cancelled" />}</div>
            <Timeline stage={o.stage} />
            {o.cancelReason && <p className="mt-2 text-2sm text-muted">Cancelled: {o.cancelReason}</p>}
            <div className="mt-5 mb-2 flex items-end justify-between gap-3"><Label>Multi-business allocation ({formatNumber(o.quantity)} {o.unit}{active.length > 1 && ` → ${active.map((a) => a.quantity).join(' / ')}`})</Label><Mono className={cn('whitespace-nowrap', sum !== o.quantity && 'text-red')}>Sum: {sum} / {o.quantity}</Mono></div>
            <div className="overflow-hidden rounded-field border border-line [&_thead]:border-t-0"><Table label="Allocation" heads={['Assigned Bakery', 'Allocated|', 'Amount|', 'Owner Response']}>{o.allocations.map((a) => <tr key={a.id} className={cn(!isActive(a) && 'text-muted')}><Td className="font-medium"><Link href={`/businesses?id=${a.business.id}`} className="hover:underline">{a.business.name}</Link><span className="block text-xs font-normal text-muted">{a.declineReason ? `“${a.declineReason}”` : isActive(a) ? `${a.business.wilaya} • ${a.productionStatus.replaceAll('_', ' ')}` : a.business.wilaya}</span></Td><Td right className="font-semibold whitespace-nowrap">{formatNumber(a.quantity)} {o.unit}</Td><Td right className="whitespace-nowrap">{formatDzd(a.amount)}</Td><Td>{o.stage === 'cancelled' && isActive(a) ? <StageBadge stage="cancelled" /> : <OfferBadge response={a.response} />}</Td></tr>)}</Table>{!o.allocations.length && <p className="p-4 text-2sm text-muted">No bakery yet</p>}</div>
            {o.disputes.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{o.disputes.map((d) => <ButtonLink key={d.id} href={`/disputes?id=${d.id}`} size="sm" variant="quiet" icon="gavel">Case #{d.code}</ButtonLink>)}</div>}
            {get('intervene') && !closed && <InterveneDialog order={o} onClose={() => set({ intervene: '' })} />}
          </section>
        );
      }}
    </Loaded>
  );
}
export function OrdersPage() {
  const { get, set } = useFilters();
  const stage = get('stage');
  const list = usePages<OrderSummary>(listPath('/admin/orders', stage === 'alert' ? { alert: 'true' } : { stage, q: get('q') }), 30_000);
  const id = get('id');
  const shown = id || list.rows?.[0]?.id;
  return (
    <Split className={NARROW} open={Boolean(id)} onBack={() => set({ id: '', intervene: '' })} detail={shown && <OrderCard key={shown} id={shown} />} list={(
      <Panel title="Recent Orders" end={<Select label="Stage" hideLabel placeholder="All Stages" value={stage} options={[['alert', 'Capacity alerts'], ...Object.entries(ORDER_STAGES)]} onChange={(event) => set({ stage: event.target.value, id: '', intervene: '' })} />}>
        <LoadedPages query={list} loading={<div className="p-4"><LoadingRows className="h-20" /></div>} empty={<Empty icon="receipt_long" title="No orders here" />}>
          {(rows) => <ul className="divide-y divide-line border-t border-line">{rows.map((o) => <li key={o.id}><button type="button" aria-current={o.id === shown || undefined} onClick={() => set({ id: o.id, intervene: '' })} className={cn('block w-full px-4 py-3 text-left hover:bg-tonal-soft', o.id === shown && 'bg-tonal-soft')}><span className="flex items-center justify-between gap-2"><Mono className={cn('font-medium', o.id === shown && 'text-primary')}>#{o.code}</Mono>{o.flag === 'capacity_alert' && o.stage !== 'cancelled' ? <Badge tone="danger">Capacity Alert</Badge> : <StageBadge stage={o.stage} />}</span><b className="mt-1 block text-sm font-medium">{formatNumber(o.quantity)} {o.item}</b><span className="text-xs text-muted">{o.customer} • {o.wilaya} • {o.bakeries.length > 1 ? `${o.bakeries.length}-Business Split` : o.bakeries.length ? 'Single Bakery' : 'No bakery'}</span></button></li>)}</ul>}
        </LoadedPages>
      </Panel>
    )} />
  );
}

/* ---------- AI matching ---------- */
const WEIGHTS: Record<string, string> = { specialization: 'Specialization Match', capacity: 'Available Capacity', reputation: 'Reputation & Punctuality', proximity: 'Wilaya Proximity' };
function RunView({ run }: { run: AdminMatchingRun }) {
  return (
    <Panel title="Businesses Considered vs Selected" note="AI reasoning, capacity availability, and proposed split" end={<span className="text-xs font-semibold text-muted">{run.candidates.length} Candidates Evaluated</span>}>
      <Table label="Businesses considered" heads={['Business', 'Cap. / Avail.', 'AI Reason', 'Proposed|', 'Validation']}>
        {run.candidates.map((c) => { const bad = c.validation === 'flagged'; return <tr key={c.id} className={cn(bad && 'bg-warning-warm/60 text-red')}><Td className="font-medium"><Link href={`/businesses?id=${c.businessId}`} className="hover:underline">{c.name}</Link><span className={cn('block text-xs font-normal', !bad && 'text-muted')}>{c.wilaya} • score {Math.round(c.score * 100)}</span></Td><Td className="whitespace-nowrap">{formatNumber(c.capacity)} / {formatNumber(c.available)}</Td><Td className={cn(!bad && 'text-muted')}>{c.reason}</Td><Td right className="font-semibold whitespace-nowrap">{formatNumber(c.proposedQty)} {run.unit}</Td><Td>{bad ? <Badge tone="danger">Flagged Error</Badge> : c.validation === 'selected' ? <Badge tone="success" icon="check">Selected</Badge> : <Badge>Considered</Badge>}</Td></tr>; })}
      </Table>
      {!run.candidates.length && <Empty icon="storefront" title="No bakery matched">No approved bakery makes this in the area.</Empty>}
      {run.needsAction && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line p-4"><p className="text-2sm">Not enough free capacity. An admin has to choose a bakery.</p><ButtonLink size="sm" href={`/orders?id=${run.orderId}&intervene=1`}>Resolve in Orders</ButtonLink></div>}
    </Panel>
  );
}
export function MatchingPage() {
  const { get, set } = useFilters();
  const counts = useGet<AdminCounts>('/admin/counts').data;
  const alert = get('show') !== 'all';
  const list = usePages<AdminMatchingRun>(alert ? '/admin/matching?alert=true' : '/admin/matching', 30_000);
  const id = get('id');
  const run = list.rows?.find((r) => r.id === id) ?? list.rows?.[0];
  return (
    <>
      <Tabs value={alert ? '' : 'all'} onChange={(show) => set({ show, id: '' })} options={[['', 'Needs Action', counts?.matching], ['all', 'All Runs']]} />
      <LoadedPages query={list} empty={<Empty icon="hub" title={alert ? 'No conflicts to solve' : 'No matching runs yet'} className="card" action={alert && <Button variant="outline" size="sm" onClick={() => set({ show: 'all' })}>See all runs</Button>}>{alert && 'Every order has enough bakeries.'}</Empty>}>
        {(rows) => run && (
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,2.1fr)]">
            <div className="flex flex-col gap-5">
              <section className="card p-5"><h2 className="mb-3 text-lg font-semibold">Detected Request</h2>
                <dl className="flex flex-col gap-3"><Info label="Order ID" mono><Link href={`/orders?id=${run.orderId}`} className="text-primary hover:underline">#{run.orderCode}</Link> ({run.wilaya})</Info><Info label="Detected Product">{run.item} ({formatNumber(run.quantity)} {run.unit})</Info><Info label="Required Specialization"><span className="mt-1 inline-block rounded-field bg-tonal px-2.5 py-1 text-xs font-semibold">{run.category}</span></Info>
                  <Info label="Matching Criteria Weights"><ul>{Object.entries(WEIGHTS).map(([key, label]) => <li key={key}>• {label}: {Math.round((run.weights[key] ?? 0) * 100)}%</li>)}</ul></Info>{run.replacement && <Info label="Why again">A bakery left, so its share was matched again.</Info>}</dl></section>
              {rows.length > 1 && <Panel title="Matching Runs"><ul className="max-h-96 divide-y divide-line overflow-y-auto border-t border-line">{rows.map((r) => <li key={r.id}><button type="button" aria-current={r.id === run.id || undefined} onClick={() => set({ id: r.id })} className={cn('block w-full px-4 py-2.5 text-left hover:bg-tonal-soft', r.id === run.id && 'bg-tonal-soft')}><span className="flex justify-between gap-2"><Mono className="font-medium">#{r.orderCode}</Mono><Badge tone={r.needsAction ? 'danger' : r.outcome === 'conflict' ? 'warning' : 'success'}>{r.needsAction ? 'Conflict' : r.outcome === 'conflict' ? 'Solved' : 'Proposed'}</Badge></span><span className="text-xs text-muted">{r.item} • {timeAgo(r.createdAt)}</span></button></li>)}</ul></Panel>}
            </div>
            <RunView run={run} />
          </div>
        )}
      </LoadedPages>
    </>
  );
}

/* ---------- Moderation ---------- */
const TARGET = { review: ['Original Customer Review', 'Reviews'], moment: ['Original Customer Moment', 'Customer Moments'], portfolio_photo: ['Original Portfolio Photo', 'Portfolio Photos'] } as const;
type ReportAction = 'dismiss' | 'restrict' | 'remove';
const ASK: Record<ReportAction, [title: string, action: string, done: string, note: string, danger?: boolean]> = {
  dismiss: ['Dismiss this report', 'Dismiss', 'Report dismissed.', 'The content stays public.'], restrict: ['Restrict visibility', 'Restrict', 'Content hidden from public pages.', 'Only the author and the bakery still see it.'],
  remove: ['Remove this content', 'Remove', 'Content removed.', 'Nobody sees it any more, and it no longer counts in the rating.', true],
};
function ReportRow({ report: r }: { report: AdminReport }) {
  const act = useAct();
  const [asking, setAsking] = useState<ReportAction | null>(null);
  return (
    <li className="grid items-start gap-5 xl:grid-cols-2">
      <section className="card p-5"><Badge className="mb-3">{TARGET[r.target][0]}</Badge>
        <div className="rounded-field border border-line p-4">
          <div className="mb-2 flex flex-wrap items-start justify-between gap-2"><h2 className="text-sm font-semibold">Author: {r.author}</h2>{r.review && <span className="text-2sm font-semibold text-red">★ {r.review.rating.toFixed(1)} / 5.0 (Read-only)</span>}</div>
          {r.review ? <><p className="text-2sm">“{r.review.body}”</p>{r.review.photos.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{r.review.photos.map((url) => <a key={url} href={url} target="_blank" rel="noreferrer"><Photo src={url} alt="Reported photo" className="size-24 rounded-field" /></a>)}</div>}<p className="mt-2 text-2sm text-muted">Target Bakery: {r.review.business.name}{r.orderCode && ` • Order #${r.orderCode}`}</p></>
            : r.post ? <><Photo src={r.post.mediaUrl} video={r.post.mediaType === 'video'} alt={r.post.title} className="h-48 w-full rounded-field" /><p className="mt-2 text-2sm"><b>{r.post.title}</b> <span className="text-muted">• {r.post.business}</span></p></> : <p className="text-2sm text-muted">The author deleted this content.</p>}
        </div>
        {r.review && <p className="mt-3 flex items-center gap-2 text-2sm text-muted"><Icon name="lock" className="size-4" />Review text and rating are immutable by admin policy.</p>}
      </section>
      <section className="card p-5"><div className="mb-3 flex items-center justify-between gap-2"><Badge tone="danger">Report Details</Badge><span className="text-2sm text-muted">Reported {timeAgo(r.createdAt)}</span></div>
        <dl className="grid grid-cols-2 gap-4"><Info label="Reported By">{r.reporter}</Info><Info label="Reason Category"><span className="text-red">{r.reason}</span></Info>{r.details && <div className="col-span-2"><Info label="Details">“{r.details}”</Info></div>}</dl>
        <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-line pt-4"><Button size="sm" variant="quiet" onClick={() => setAsking('dismiss')}>Dismiss Report</Button><Button size="sm" variant="dark" onClick={() => setAsking('restrict')}>Restrict Visibility</Button><Button size="sm" onClick={() => setAsking('remove')}>Remove Content</Button></div></section>
      {asking && <ReasonDialog title={ASK[asking][0]} action={ASK[asking][1]} danger={ASK[asking][4]} onClose={() => setAsking(null)} onSubmit={(reason) => act(`/admin/reports/${r.id}/action`, { action: asking, reason }, ASK[asking][2])}><p className="text-sm text-muted">{ASK[asking][3]}</p></ReasonDialog>}
    </li>
  );
}
export function ModerationPage() {
  const { get, set } = useFilters();
  const target = get('target');
  const counts = useGet<AdminCounts>('/admin/counts').data;
  const list = usePages<AdminReport>(listPath('/admin/reports', { target }), 30_000);
  return (
    <>
      <Tabs value={target} onChange={(value) => set({ target: value })} options={[['', 'All Reported', counts?.reports], ...(['moment', 'review', 'portfolio_photo'] as const).map((key): [string, string, number] => [key, TARGET[key][1], counts?.reportTargets[key] ?? 0])]} />
      <LoadedPages query={list} loading={<LoadingRows className="h-56" />} empty={<Empty icon="shield" title="Nothing to check" className="card">Reported reviews and photos appear here.</Empty>}>{(rows) => <ul className="flex flex-col gap-6">{rows.map((report) => <ReportRow key={report.id} report={report} />)}</ul>}</LoadedPages>
    </>
  );
}

/* ---------- Disputes ---------- */
function DecisionForm({ dispute }: { dispute: DisputeDetail }) {
  const form = useForm(decisionSchema, { outcome: 'partial_refund' as string, refundAmount: dispute.claimedAmount ? String(dispute.claimedAmount) : '', reason: '' });
  const decide = useSend((body: object) => post(`/admin/disputes/${dispute.id}/decision`, body), { done: 'Decision sent to the customer and the bakery.', refreshes: ['/admin'], onError: form.fail });
  const partial = form.values.outcome === 'partial_refund';
  return (
    <form noValidate className="flex flex-col gap-4 border-t border-line pt-4" onSubmit={(event) => { event.preventDefault(); const body = form.check(partial ? undefined : { refundAmount: 0 }); if (body) decide.mutate(body); }}>
      <Label>Resolution decision</Label>
      <div className="grid gap-3 sm:grid-cols-2"><Select {...form.field('outcome')} label="Outcome" options={DISPUTE_OUTCOMES} />{partial ? <Input {...form.field('refundAmount')} label="Refund Amount (DZD)" type="number" min={1} /> : <div className="flex flex-col gap-1.5"><span className="field-label">Resolution Status</span><p className="control flex items-center">Resolved{form.values.outcome === 'full_refund' ? ' — Refund Issued' : ''}</p></div>}</div>
      <Textarea {...form.field('reason')} label="Mandatory Decision Reason *" maxLength={500} placeholder="Summarize evidence from order timeline and communication log..." />
      <p className="text-2sm text-muted">Refunds are paid by the bakery to the customer directly. Delica does not move money.</p>
      <Button size="sm" type="submit" className="self-end" busy={decide.isPending}>Submit Decision</Button>
    </form>
  );
}
function DisputeCard({ id }: { id: string }) {
  const path = `/admin/disputes/${id}`;
  const query = useGet<DisputeDetail>(path, { every: 20_000 });
  return (
    <Loaded query={query} loading={<LoadingRows rows={1} className="h-[480px]" />}>
      {(d) => (
        <section className="card flex flex-col gap-4 p-5">
          <div className="flex items-start justify-between gap-3 border-b border-line pb-4"><div><h2 className="text-lg font-semibold">Case #{d.code} — <Link href={`/orders?id=${d.orderId}`} className="hover:underline">Order #{d.orderCode}</Link></h2><p className="text-2sm text-muted">Claimed Amount: {d.claimedAmount ? formatDzd(d.claimedAmount) : 'none'} • Resolution Status: {d.status === 'resolved' ? <b className="font-semibold text-green">{d.outcome ? DISPUTE_OUTCOMES[d.outcome] : 'Resolved'}</b> : <b className="font-semibold text-red">Pending Admin Decision</b>}</p></div>{d.status !== 'resolved' && <Badge tone={isUrgent(d.slaDueAt) ? 'danger' : 'warning'}>SLA: {timeLeft(d.slaDueAt)}</Badge>}</div>
          <Label>Permitted in-platform communication log</Label>
          <div className="rounded-field border border-line p-4">{d.messages.length ? <MessageLog messages={d.messages} /> : <p className="text-2sm text-muted">No messages yet</p>}</div>
          {d.status === 'resolved' ? <div className="rounded-field bg-success p-4 text-2sm text-on-success"><b className="block">{d.outcome && DISPUTE_OUTCOMES[d.outcome]}{d.refundAmount ? ` (${formatDzd(d.refundAmount)})` : ''}</b>{d.decisionReason}</div> : <><MessageForm path={`${path}/messages`} cacheKey={path} /><DecisionForm dispute={d} /></>}
        </section>
      )}
    </Loaded>
  );
}
export function DisputesPage() {
  const { get, set } = useFilters();
  const status = get('status');
  const list = usePages<DisputeSummary>(listPath('/admin/disputes', { status }), 30_000);
  const id = get('id');
  const shown = id || list.rows?.[0]?.id;
  return (
    <Split className={NARROW} open={Boolean(id)} onBack={() => set({ id: '' })} detail={shown && <DisputeCard key={shown} id={shown} />} list={(
      <Panel title={status === 'resolved' ? 'Closed Cases' : 'Active Cases'} end={<Select label="Status" hideLabel placeholder="All Cases" value={status} options={keysOf(DISPUTE_STATUSES).map((key) => [key, DISPUTE_STATUSES[key]])} onChange={(event) => set({ status: event.target.value, id: '' })} />}>
        <LoadedPages query={list} loading={<div className="p-4"><LoadingRows className="h-20" /></div>} empty={<Empty icon="gavel" title="No cases here" />}>
          {(rows) => <ul className="divide-y divide-line border-t border-line">{rows.map((d) => <li key={d.id}><button type="button" aria-current={d.id === shown || undefined} onClick={() => set({ id: d.id })} className={cn('block w-full px-4 py-3 text-left hover:bg-tonal-soft', d.id === shown && 'bg-tonal-soft')}><span className="flex items-center justify-between gap-2"><Mono className={cn('font-medium', d.id === shown && 'text-primary')}>#{d.code}</Mono><DisputeBadge status={d.status} /></span><b className="mt-1 block text-sm font-medium">{d.title}</b><span className="block text-xs text-muted">Order #{d.orderCode} • {d.customer} vs {d.business}</span><span className="text-xs text-muted">Opened {formatDateTime(d.createdAt)}</span></button></li>)}</ul>}
        </LoadedPages>
      </Panel>
    )} />
  );
}
