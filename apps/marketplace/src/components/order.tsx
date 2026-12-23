'use client';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, use, useState, type ReactNode } from 'react';
import {
  plural, PRODUCTION_STATUSES, disputeSchema, formatDate, formatDateTime, formatDzd, formatNumber, isActive, keysOf, reviewSchema, sampleDecisionSchema, statusIndex, timeAgo,
  type AllocationView, type DisputeDetail, type MediaView, type OrderDetail, type OrderSummary, type SampleView,
} from '@delica/shared';
import { Guard } from '@delica/ui/guard';
import { Code, DisputeBadge, LevelBadge, OfferBadge, ProductionBadge, SampleBadge, StageBadge } from '@delica/ui/status';
import {
  Avatar, Button, ButtonLink, Card, Confirm, Dialog, Empty, Fact, Icon, IconButton, Input, Loaded, LoadedPages, LoadingRows, Photo, Progress, RatingInput, Select, Textarea, UploadButton, type IconName,
} from '@delica/ui';
import { newKey, type ApiError } from '@delica/ui/api';
import { post, useGet, usePages, useSend } from '@delica/ui/data';
import { useForm } from '@delica/ui/form';
import { cn } from '@delica/ui/utils';
import { Container, PageTitle } from './page';

const FAST = 10_000;
const RELATED = ['/orders', '/account', '/me/reviews'];
const OrderContext = createContext<OrderDetail | null>(null);
const useOrder = () => use(OrderContext)!;
const pieces = (unit: string) => (unit === 'pieces' ? 'pcs' : unit);
const active = (order: OrderDetail) => order.allocations.filter(isActive);
const accepted = (order: OrderDetail) => order.allocations.filter((a) => a.response === 'accepted');

export function OrderShell({ id, children }: { id: string; children: ReactNode }) {
  return (
    <Container className="py-6 md:py-8">
      <Guard roles={['customer']} login="/login">{() => <OrderLoader id={id}>{children}</OrderLoader>}</Guard>
    </Container>
  );
}
function OrderLoader({ id, children }: { id: string; children: ReactNode }) {
  const query = useGet<OrderDetail>(`/orders/${id}`, { every: FAST });
  const path = usePathname();
  const base = `/orders/${id}`;
  return (
    <Loaded query={query} loading={<LoadingRows className="h-40" />}>
      {(order) => (
        <OrderContext value={order}>
          <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2">
            <Link href="/account" className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-primary hover:underline"><Icon name="chevron_left" className="size-4" />My orders</Link>
            <Code>{order.code}</Code><StageBadge stage={order.stage} />
            <nav aria-label="Order" className="flex w-full gap-1 no-scrollbar overflow-x-auto sm:ml-auto sm:w-auto">
              {([['', 'Bakeries'], ['/samples', order.samplesPending ? `Samples (${order.samplesPending})` : 'Samples'], ['/tracking', 'Tracking'], ...(order.reviewsDue ? [['/review', 'Review']] : [])] as [string, string][]).map(([suffix, label]) => (
                <Link key={suffix} href={base + suffix} aria-current={path === base + suffix ? 'page' : undefined} className={cn('flex min-h-10 items-center rounded-field px-4 text-sm font-semibold', path === base + suffix ? 'bg-primary text-white' : 'hover:bg-tonal-soft')}>{label}</Link>
              ))}
            </nav>
          </div>
          {children}
        </OrderContext>
      )}
    </Loaded>
  );
}
const BakeryName = ({ a, children, className }: { a: AllocationView; children?: ReactNode; className?: string }) => (
  <div className={cn('flex items-center gap-3', className)}><Avatar src={a.business.avatarUrl} name={a.business.name} className="size-12" /><div className="min-w-0"><h2 className="font-bold">{a.business.name}</h2><p className="text-sm text-muted">{children}</p></div></div>
);

/* ---------- Bakeries and the split ---------- */
function AllocationCard({ a, onBackups }: { a: AllocationView; onBackups: () => void }) {
  const order = useOrder();
  const closed = order.stage === 'cancelled';
  const gone = !closed && (a.response === 'declined' || a.response === 'expired');
  const searching = gone && !a.replacedBy;
  const replacement = order.allocations.find((other) => other.id === a.replacedBy)?.business.name ?? 'Another bakery';
  return (
    <article className={cn('card flex flex-col gap-4 p-5', gone && 'border-2 border-red/50', a.response === 'replaced' && 'opacity-75')}>
      <div className="flex items-center justify-between">{closed ? <StageBadge stage="cancelled" /> : <OfferBadge response={a.response} />}<b className="text-xl text-primary">{formatNumber(a.quantity)} {pieces(order.unit)}</b></div>
      <BakeryName a={a}>{a.business.wilaya} • {a.business.ratingCount ? `${a.business.ratingAvg.toFixed(1)} ★ (${plural(a.business.ratingCount, 'review')})` : 'New on Delica'}</BakeryName>
      {gone ? (
        <div className="flex gap-3 rounded-field border border-orange/40 bg-warning-warm p-3 text-sm text-on-warning">
          <Icon name={searching ? 'autorenew' : 'check_circle'} />
          <p><b className="block">{searching ? 'Replacement being found' : `${replacement} takes over`}</b>{searching ? `We are matching another trusted bakery for these ${formatNumber(a.quantity)} ${order.unit}. You do not need to do anything.` : 'Your quantity, price and date stay the same.'}</p>
        </div>
      ) : (
        <div className="rounded-field border border-line/50 p-3 text-sm"><p className="text-xs font-medium text-muted">Why AI selected this bakery</p><p>{a.reason}</p></div>
      )}
      <div className="mt-auto flex flex-col gap-2">
        {a.response === 'pending' && !closed && <p className="flex items-center gap-1.5 text-xs text-muted"><Icon name="timer" className="size-4" />Answers by {formatDateTime(a.respondBy)}</p>}
        {searching ? <Button onClick={onBackups}>View Backup Candidates</Button> : <ButtonLink variant="outline" href={`/bakeries/${a.business.slug}`}>View Bakery</ButtonLink>}
      </div>
    </article>
  );
}
export function AllocationPage() {
  const order = useOrder();
  const [dialog, setDialog] = useState<'backups' | 'cancel' | null>(null);
  const shares = active(order);
  const covered = shares.reduce((sum, a) => sum + a.quantity, 0);
  const path = `/orders/${order.id}`;
  const cancel = useSend(() => post<OrderDetail>(`${path}/cancel`, { reason: '' }), { refreshes: RELATED, done: 'Your order is cancelled.', onSuccess: () => setDialog(null) });
  const open = order.stage !== 'completed' && order.stage !== 'cancelled';
  const canCancel = open && order.allocations.every((a) => a.productionStatus === 'not_started' || !isActive(a));
  const colours = ['bg-primary', 'bg-ai', 'bg-star', 'bg-line'];
  const details = ([['Size / weight', order.sizeWeight], ['Flavors', order.flavors], ['Fillings', order.fillings], ['Colors', order.colors], ['Decorations', order.decorations], ['Requirements', order.requirements], ['Instructions', order.instructions], ['Guests', order.guests && formatNumber(order.guests)]] as const).filter(([, value]) => value);
  return (
    <div className="flex flex-col gap-6">
      <Card className="flex flex-col gap-5 p-6 md:flex-row md:items-center md:justify-between">
        <div><h1 className="text-2xl font-bold sm:text-3xl">{formatNumber(order.quantity)} {order.item}</h1>
          <p className="mt-1 text-sm text-muted">{order.stage === 'cancelled' ? 'This order was cancelled.' : shares.length > 1 ? `Split across ${shares.length} matched bakeries so your full order is ready on ${formatDate(order.deadlineAt)}.` : shares.length ? `Made by ${shares[0]!.business.name}, ready on ${formatDate(order.deadlineAt)}.` : 'We are looking for bakeries that can make this in time.'}</p></div>
        <dl className="flex shrink-0 divide-x divide-line rounded-card border border-line/60 py-3"><div className="px-5"><dt className="text-xs text-muted">Allocated Total</dt><dd className="text-2xl font-bold text-primary">{formatNumber(covered)} / {formatNumber(order.quantity)}</dd></div><div className="px-5"><dt className="text-xs text-muted">Split</dt><dd className="mt-1 font-bold">{shares.map((a) => formatNumber(a.quantity)).join(' / ') || '—'}</dd></div></dl>
      </Card>
      {order.missing > 0 && open && <p role="status" className="flex gap-3 rounded-card bg-warning p-4 text-sm text-on-warning"><Icon name="autorenew" /><span><b>{formatNumber(order.missing)} {order.unit} still need a bakery.</b> Our team is looking at it and will tell you as soon as one is found.</span></p>}
      {order.samplesPending > 0 && <p className="flex flex-wrap items-center gap-3 rounded-card bg-tonal py-3 pr-3 pl-5 text-sm"><Icon name="photo_camera" className="text-primary" /><b className="flex-1">{order.samplesPending} sample{order.samplesPending > 1 ? 's are' : ' is'} waiting for your answer.</b><ButtonLink href={`${path}/samples`}>Review Samples</ButtonLink></p>}
      {shares.length > 0 && (
        <Card><div className="mb-3 flex flex-wrap justify-between gap-2"><h2 className="text-sm font-semibold">Quantity Breakdown</h2><p className="text-xs text-muted">{shares.map((a) => formatNumber(a.quantity)).join(' + ')} = {formatNumber(covered)} {order.unit}</p></div>
          <div className="flex h-4 gap-0.5 overflow-hidden rounded-full bg-tonal" role="img" aria-label={shares.map((a) => `${a.business.name}: ${a.quantity}`).join(', ')}>{shares.map((a, i) => <span key={a.id} title={`${a.business.name}: ${a.quantity}`} className={colours[i % colours.length]} style={{ width: `${(a.quantity / order.quantity) * 100}%` }} />)}</div>
        </Card>
      )}
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">{order.allocations.toSorted((x, y) => Number(isActive(y)) - Number(isActive(x))).map((a) => <AllocationCard key={a.id} a={a} onBackups={() => setDialog('backups')} />)}</div>
      <Card className="p-6">
        <h2 className="mb-4 text-xl font-bold">Order Details</h2>
        <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <Fact label="Total">{formatDzd(order.total)}</Fact><Fact label="Ready by">{formatDateTime(order.deadlineAt)}</Fact><Fact label={order.fulfilment === 'delivery' ? 'Delivery to' : 'Pickup'}>{[order.address, order.wilaya].filter(Boolean).join(', ')}</Fact><Fact label="Type">{order.category}</Fact>
          {details.map(([label, value]) => <Fact key={label} label={label} className={String(value).length > 40 ? 'sm:col-span-2' : undefined}>{value}</Fact>)}
        </dl>
        {order.attachments.length > 0 && <ul className="mt-5 flex flex-wrap gap-3">{order.attachments.map((file) => <li key={file.id}><a href={file.url} target="_blank" rel="noreferrer" className="block w-28 text-center text-xs font-semibold">{file.type === 'photo' ? <Photo src={file.url} alt={file.name} className="mb-1 h-24 w-28 rounded-field" /> : <span className="mb-1 flex h-24 items-center justify-center rounded-field bg-tonal"><Icon name="download" /></span>}<span className="block truncate">{file.name}</span></a></li>)}</ul>}
        {order.disputes.length > 0 && <ul className="mt-5 flex flex-col gap-2">{order.disputes.map((dispute) => <li key={dispute.id}><Link href={`/account/disputes/${dispute.id}`} className="flex flex-wrap items-center gap-2 rounded-field bg-tonal-soft p-3 text-sm font-semibold"><Icon name="gavel" />{dispute.title}<DisputeBadge status={dispute.status} /></Link></li>)}</ul>}
        <div className="mt-6 flex flex-wrap gap-3 border-t border-line/40 pt-5">
          {accepted(order).length > 0 && <ButtonLink variant="quiet" icon="flag" href={`${path}/dispute`}>Report a problem</ButtonLink>}
          {canCancel && <Button variant="danger" onClick={() => setDialog('cancel')}>Cancel order</Button>}
          {!open && <ButtonLink icon="replay" href={`/order/new?item=${encodeURIComponent(order.item)}&quantity=${order.quantity}`}>Order again</ButtonLink>}
        </div>
      </Card>
      {dialog === 'cancel' && <Confirm title="Cancel this order?" action="Cancel order" danger busy={cancel.isPending} onConfirm={() => cancel.mutate(undefined)} onClose={() => setDialog(null)}>The bakeries are told at once. You cannot undo this.</Confirm>}
      {dialog === 'backups' && (
        <Dialog title="Backup candidates" onClose={() => setDialog(null)} className="max-w-lg">
          <p className="text-sm text-muted">These bakeries fit your order best. We ask them in this order.</p>
          {order.backups.length ? <ul className="flex flex-col gap-3">{order.backups.map((backup) => <li key={backup.id} className="rounded-control border border-line/60 p-4"><div className="mb-1 flex items-center justify-between gap-2"><Link href={`/bakeries/${backup.slug}`} className="font-bold hover:underline">{backup.name}</Link><LevelBadge level={backup.level} /></div><p className="text-sm text-muted">{backup.wilaya} • {backup.ratingAvg.toFixed(1)} ★ • {formatNumber(backup.available)} {pieces(order.unit)} free</p><p className="text-sm">{backup.reason}</p></li>)}</ul> : <Empty icon="search" title="No backup yet" className="py-6">Our team is contacting more bakeries for you.</Empty>}
        </Dialog>
      )}
    </div>
  );
}

/* ---------- Samples ---------- */
type Decision = 'approve' | 'request_changes' | 'reject';
const NEXT = { approve: 'approved', request_changes: 'needs_modification', reject: 'rejected' } as const;
function SampleCard({ order, a }: { order: Pick<OrderDetail, 'id' | 'unit' | 'stage'>; a: AllocationView }) {
  const client = useQueryClient();
  const [asking, setAsking] = useState<Exclude<Decision, 'approve'> | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();
  const [key] = useState(newKey);
  const path = `/orders/${order.id}`;
  const sample = a.samples[0];
  const decide = useSend((input: { decision: Decision; note: string; sample: SampleView }) => post<OrderDetail>(`/samples/${input.sample.id}/decision`, { decision: input.decision, note: input.note }, `${key}-${input.sample.id}`), {
    refreshes: RELATED,
    optimistic: { path, update: (current: OrderDetail, input) => ({
      ...current, allocations: current.allocations.map((row) => ({ ...row, samples: row.samples.map((s) => (s.id === input.sample.id ? { ...s, status: NEXT[input.decision], customerNote: input.note || null, reviewedAt: new Date().toISOString() } : s)) })),
    }) },
    onSuccess: (detail) => { client.setQueryData([path], detail); setAsking(null); setNote(''); },
  });
  const closed = order.stage === 'cancelled';
  const waiting = sample?.status === 'awaiting_review' && !closed;
  const send = (decision: Decision) => {
    const checked = sampleDecisionSchema.safeParse({ decision, note });
    if (!checked.success) return setError(checked.error.issues[0]!.message);
    decide.mutate({ ...checked.data, sample: sample! });
  };
  return (
    <article className={cn('card flex flex-col overflow-hidden', waiting && 'border-2 border-line')}>
      <Photo src={sample?.mediaUrl} video={sample?.mediaType === 'video'} alt={sample ? `Sample from ${a.business.name}` : 'No sample yet'} className="h-56 w-full" />
      <div className="flex flex-1 flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2"><BakeryName a={a} className="min-w-40 flex-1">{formatNumber(a.quantity)} {order.unit}</BakeryName>{sample && <SampleBadge status={sample.status} />}</div>
        {sample ? (
          <div className="flex flex-col gap-1 text-sm text-muted">{sample.caption && <p>“{sample.caption}”</p>}{sample.customerNote && <p><b className="text-ink">Your note:</b> “{sample.customerNote}”</p>}{sample.revision > 1 && <p className="text-xs">Version {sample.revision}</p>}</div>
        ) : <p className="text-sm text-muted">{a.business.name} {closed ? 'had not sent a sample when the order was cancelled.' : 'is preparing a test batch. We tell you when the photo is here.'}</p>}
        <div className="mt-auto">
          {waiting ? (
            <div className="grid grid-cols-2 gap-2">
              <Button className="col-span-2" busy={decide.isPending} onClick={() => send('approve')}>{sample.revision > 1 ? 'Approve Updated Sample' : 'Approve Sample'}</Button>
              <Button variant="outline" size="sm" className="min-h-11" onClick={() => setAsking('request_changes')}>Request Modifications</Button>
              <Button variant="danger" size="sm" className="min-h-11" onClick={() => setAsking('reject')}>Reject</Button>
            </div>
          ) : sample?.status === 'approved' ? <p className="rounded-field bg-success p-2.5 text-center text-xs font-semibold text-on-success">Approved on {formatDate(sample.reviewedAt!)}</p>
            : sample && <p className="rounded-field bg-tonal p-2.5 text-center text-xs font-semibold">{closed ? 'This order was cancelled' : 'Waiting for a new sample'}</p>}
        </div>
      </div>
      {asking && (
        <Dialog title={asking === 'reject' ? 'Reject this sample?' : 'What should change?'} onClose={() => setAsking(null)}>
          <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); send(asking); }}>
            <p className="text-sm text-muted">{a.business.name} reads your note and sends a new photo.</p>
            <Textarea label="Your note" value={note} error={error} maxLength={500} autoFocus placeholder="Please use lighter ivory frosting so all batches match." onChange={(event) => { setNote(event.target.value); setError(undefined); }} />
            <Button type="submit" variant={asking === 'reject' ? 'danger' : 'primary'} busy={decide.isPending}>{asking === 'reject' ? 'Reject sample' : 'Send request'}</Button>
          </form>
        </Dialog>
      )}
    </article>
  );
}
const SampleGrid = ({ order, only }: { order: OrderDetail; only?: (a: AllocationView) => boolean }) => <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,320px),1fr))] gap-6">{accepted(order).filter(only ?? (() => true)).map((a) => <SampleCard key={a.id} order={order} a={a} />)}</div>;
export function SamplesPage() {
  const order = useOrder();
  return (
    <>
      <PageTitle title="Sample Approval">Review and approve sample photos independently for each participating bakery before full production begins.</PageTitle>
      {accepted(order).length ? <SampleGrid order={order} /> : <Empty icon="photo_camera" title="No samples yet" className="card">Samples arrive after the bakeries accept your order.</Empty>}
    </>
  );
}
function PendingSamples({ id }: { id: string }) {
  const query = useGet<OrderDetail>(`/orders/${id}`, { every: FAST });
  return <Loaded query={query}>{(order) => <section className="flex flex-col gap-3"><h2 className="flex flex-wrap items-center gap-2 font-bold"><Code>{order.code}</Code><Link href={`/orders/${id}/samples`} className="hover:underline">{order.quantity} {order.item}</Link></h2><SampleGrid order={order} only={(a) => Boolean(a.samples[0])} /></section>}</Loaded>;
}
export function AllSamplesPage() {
  const orders = usePages<OrderSummary>('/orders?filter=samples', FAST);
  return (
    <>
      <PageTitle title="Pending Sample Approvals">Full production starts only after you approve.</PageTitle>
      <LoadedPages query={orders} empty={<Empty icon="photo_camera" title="Nothing to approve" className="card">When a bakery sends a sample photo, you find it here.</Empty>}>{(rows) => <div className="flex flex-col gap-8">{rows.map((order) => <PendingSamples key={order.id} id={order.id} />)}</div>}</LoadedPages>
    </>
  );
}

/* ---------- Tracking ---------- */
const STEP_ICON: Partial<Record<string, IconName>> = { not_started: 'schedule', in_progress: 'bakery_dining', completed: 'check_circle', ready_for_delivery: 'local_shipping' };
export function TrackingPage() {
  const order = useOrder();
  const [receiving, setReceiving] = useState<AllocationView | null>(null);
  const received = useSend((id: string) => post<OrderDetail>(`/allocations/${id}/received`), { refreshes: RELATED, done: 'Thank you! Enjoy your pastries.', onSuccess: () => setReceiving(null) });
  const closed = order.stage === 'cancelled';
  const rows = closed ? [] : accepted(order);
  return (
    <div className="flex flex-col gap-5">
      <Card className="p-6">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-2xl font-bold sm:text-3xl">Live Order Tracking</h1><p className="text-sm text-muted">{formatNumber(order.quantity)} {order.item} • {order.fulfilment === 'delivery' ? 'Delivery' : 'Pickup'} {formatDate(order.deadlineAt)} ({order.wilaya})</p></div><p className="sm:text-right"><span className="block text-xs text-muted">Overall Progress</span><b className="text-2xl text-primary">{order.progress}% Complete</b></p></div>
        <Progress value={order.progress} label="Overall progress" />
      </Card>
      {!rows.length && <Empty icon={closed ? 'cancel' : 'local_shipping'} title={closed ? 'This order was cancelled' : 'Nothing to track yet'} className="card">{closed ? 'The bakeries were told, and nothing is being baked.' : 'Tracking starts when a bakery accepts your order.'}</Empty>}
      {rows.map((a) => {
        const at = statusIndex(a.productionStatus);
        return (
          <Card key={a.id} className="flex flex-col gap-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3"><Avatar src={a.business.avatarUrl} name={a.business.name} className="size-12" /><div><h2 className="text-xl font-bold">{a.business.name} <span className="text-sm font-medium text-muted">({formatNumber(a.quantity)} {order.unit})</span></h2><p className="text-sm text-muted">Deadline: {formatDateTime(a.deadlineAt)} • Updated {timeAgo(a.updatedAt)}</p></div></div>
              <ProductionBadge status={a.productionStatus} />
            </div>
            <ol className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              {keysOf(PRODUCTION_STATUSES).slice(0, 4).map((status, i) => (
                <li key={status} aria-current={i === at ? 'step' : undefined} className={cn('flex min-h-11 items-center gap-2 rounded-field px-3 text-2sm font-semibold', i < at ? 'bg-success text-on-success' : i === at ? 'bg-primary text-white' : 'bg-tonal text-muted')}><Icon name={i < at ? 'check_circle' : i === at ? STEP_ICON[status]! : 'radio_button_unchecked'} className="size-[18px]" />{PRODUCTION_STATUSES[status]}</li>
              ))}
            </ol>
            {a.note && <p className="text-sm">Latest update: “{a.note}”</p>}
            {a.productionStatus === 'ready_for_delivery' && <Button icon="check" className="self-start" onClick={() => setReceiving(a)}>I received this</Button>}
            {a.productionStatus === 'delivered' && !a.reviewId && <ButtonLink icon="star" href={`/orders/${order.id}/review?bakery=${a.id}`} className="self-start">Write a Review</ButtonLink>}
          </Card>
        );
      })}
      {receiving && <Confirm title="Did you receive everything?" action="Yes, I received it" busy={received.isPending} onConfirm={() => received.mutate(receiving.id)} onClose={() => setReceiving(null)}>This closes the part made by {receiving.business.name}: {formatNumber(receiving.quantity)} {order.unit}. If something is missing, report a problem instead.</Confirm>}
    </div>
  );
}
export function AllTrackingPage() {
  const orders = usePages<OrderSummary>('/orders?filter=tracking', FAST);
  return (
    <>
      <PageTitle title="Order Tracking">Orders that are being baked or are on their way.</PageTitle>
      <LoadedPages query={orders} empty={<Empty icon="local_shipping" title="Nothing on its way" className="card">Orders appear here once their samples are approved.</Empty>}>
        {(rows) => <ul className="flex flex-col gap-4">{rows.map((order) => <li key={order.id} className="card p-5"><div className="mb-3 flex flex-wrap items-center justify-between gap-3"><div><p className="mb-1 flex gap-2"><Code>{order.code}</Code><StageBadge stage={order.stage} /></p><h2 className="font-bold">{order.quantity} {order.item}</h2><p className="text-sm text-muted">{formatDate(order.deadlineAt)} • {order.bakeries.join(', ')}</p></div><ButtonLink variant="outline" href={`/orders/${order.id}/tracking`}>Track Order</ButtonLink></div><Progress value={order.progress} label={`${order.item} progress`} /><p className="mt-1 text-right text-xs font-semibold text-primary">{order.progress}%</p></li>)}</ul>}
      </LoadedPages>
    </>
  );
}

/* ---------- Review and problem report ---------- */
const Uploaded = ({ photos, onRemove }: { photos: MediaView[]; onRemove: (id: string) => void }) => photos.map((photo) => (
  <div key={photo.id} className="relative"><Photo src={photo.url} alt={photo.name} className="h-28 w-full rounded-field" /><IconButton name="close" label={`Remove ${photo.name}`} onClick={() => onRemove(photo.id)} className="absolute top-1 right-1 size-9 bg-surface" /></div>
));
export function ReviewPage({ bakery }: { bakery?: string }) {
  const order = useOrder();
  const router = useRouter();
  const rows = accepted(order).filter((a) => a.productionStatus === 'delivered' && !a.reviewId);
  const form = useForm(reviewSchema, { allocationId: rows.some((a) => a.id === bakery) ? bakery! : rows[0]?.id ?? '', rating: 0, body: '', occasion: '' });
  const [photos, setPhotos] = useState<MediaView[]>([]);
  const publish = useSend((body: object) => post('/reviews', body), {
    refreshes: [...RELATED, '/businesses'], done: 'Your Customer Moment is published.', onError: form.fail,
    onSuccess: () => { setPhotos([]); router.push(rows.length > 1 ? `/orders/${order.id}/tracking` : '/account/reviews'); },
  });
  if (!rows.length && !publish.isPending) return <Empty icon="reviews" title="Nothing to review" className="card" action={<ButtonLink href="/account/reviews">My reviews</ButtonLink>}>You can review a bakery once its part of the order is delivered.</Empty>;
  return (
    <form noValidate className="card mx-auto flex max-w-[720px] flex-col gap-6 p-5 sm:p-8" onSubmit={(event) => { event.preventDefault(); const body = form.check({ photoIds: photos.map((p) => p.id) }); if (body) publish.mutate(body); }}>
      <div className="border-b border-line/50 pb-5"><h1 className="text-2xl font-bold sm:text-3xl">Publish a Customer Moment</h1><p className="mt-1 text-sm text-muted">Share your real experience and celebration photos. Your review will carry a Verified Purchase badge.</p></div>
      <fieldset><legend className="mb-2 text-sm font-semibold">Which bakery is this feedback about?</legend>
        <div className="grid gap-3 sm:grid-cols-3">{rows.map((a) => {
          const on = form.values.allocationId === a.id;
          return <label key={a.id} className={cn('flex min-h-16 cursor-pointer items-center gap-2.5 rounded-control border p-3 text-sm font-semibold has-focus-visible:outline-2 has-focus-visible:outline-primary', on ? 'border-2 border-primary bg-tonal-soft' : 'border-line')}><input type="radio" name="bakery" checked={on} onChange={() => form.set('allocationId', a.id)} className="size-4 accent-primary" />{a.business.name} ({formatNumber(a.quantity)} {pieces(order.unit)})</label>;
        })}</div>
      </fieldset>
      <RatingInput value={form.values.rating} error={form.errors.rating} onChange={(value) => form.set('rating', value)} />
      <Textarea {...form.field('body')} label="Your Review" rows={4} maxLength={1000} placeholder="How did it taste, look and arrive?" />
      <Input {...form.field('occasion')} label="Occasion (optional)" placeholder="Engagement, birthday, family gathering…" maxLength={60} />
      <div><p className="mb-2 text-sm font-semibold">Upload Celebration Photos</p><div className="grid grid-cols-2 gap-3 sm:grid-cols-3"><Uploaded photos={photos} onRemove={(id) => setPhotos((list) => list.filter((p) => p.id !== id))} />{photos.length < 4 && <UploadButton label="Add photo" className="h-28" onUploaded={(media) => setPhotos((list) => [...list, media])} />}</div></div>
      <div className="flex flex-wrap justify-end gap-3 border-t border-line/50 pt-5"><Button variant="quiet" onClick={() => router.back()}>Cancel</Button><Button type="submit" busy={publish.isPending}>Publish Customer Moment</Button></div>
    </form>
  );
}
export function DisputePage() {
  const order = useOrder();
  const router = useRouter();
  const rows = accepted(order);
  const form = useForm(disputeSchema, { allocationId: rows[0]?.id ?? '', title: '', claimedAmount: '', message: '' });
  const send = useSend((body: object) => post<DisputeDetail>('/disputes', body), { refreshes: [...RELATED, '/disputes'], done: 'Your report is sent to the bakery and our team.', onSuccess: (dispute) => router.push(`/account/disputes/${dispute.id}`), onError: (error: ApiError) => form.fail(error) });
  if (!rows.length) return <Empty icon="gavel" title="No bakery to report" className="card">No bakery has accepted this order yet.</Empty>;
  return (
    <form noValidate className="card mx-auto flex max-w-[720px] flex-col gap-5 p-5 sm:p-8" onSubmit={(event) => { event.preventDefault(); const body = form.check(); if (body) send.mutate(body); }}>
      <div className="border-b border-line/50 pb-5"><h1 className="text-2xl font-bold sm:text-3xl">Report a problem</h1><p className="mt-1 text-sm text-muted">The bakery can answer at once. If you cannot agree, our team decides within 48 hours.</p></div>
      <Select {...form.field('allocationId')} label="Which bakery?" options={rows.map((a) => [a.id, `${a.business.name} (${formatNumber(a.quantity)} ${pieces(order.unit)}, ${formatDzd(a.amount)})`])} />
      <Input {...form.field('title')} label="What is wrong, in a few words?" placeholder="20 pieces are missing" maxLength={120} />
      <Textarea {...form.field('message')} label="What happened?" rows={4} maxLength={1000} placeholder="Tell us when it arrived and what was different from your order." />
      <Input {...form.field('claimedAmount')} label="Amount you ask back in DZD (optional)" type="number" inputMode="numeric" min={0} />
      <div className="flex flex-wrap justify-end gap-3"><Button variant="quiet" onClick={() => router.back()}>Go back</Button><Button type="submit" busy={send.isPending}>Send report</Button></div>
    </form>
  );
}
