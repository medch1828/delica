'use client';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  DECLINE_REASONS, PRODUCTION_STATUSES, answerBaker, canMoveTo, declineSchema, explainOrder, formatDateTime, formatDay, formatDzd, formatNumber, formatPhone, isUrgent, keysOf, sampleSchema, timeLeft,
  type BakerOrder, type MediaView, type Opportunity, type Page, type ProductionStatus, type SampleView,
} from '@delica/shared';
import { useUser } from '@delica/ui/guard';
import { ProductionBadge } from '@delica/ui/status';
import { Badge, Button, ButtonLink, Card, Chip, Confirm, Dialog, Empty, Fact, IMAGE_TYPES, Icon, IconButton, Input, Loaded, LoadedPages, LoadingRows, Photo, Textarea, UploadButton, VIDEO_TYPES } from '@delica/ui';
import { newKey } from '@delica/ui/api';
import { post, useGet, usePages, useSend } from '@delica/ui/data';
import { useDictation, useSpeech } from '@/lib/speech';
import { toast } from '@delica/ui/toast';
import { cn, firstName } from '@delica/ui/utils';
import { ACTIVE_ORDERS, useHelpOrder } from './help';
import { needsConfirm } from './shell';
import { CountDot, DarijaPlayer, PageHead, Rich, factsOf } from './ui';

const RELATED = ['/baker/orders', '/baker/opportunities', '/baker/dashboard', '/baker/earnings', '/baker/reputation'];
const Due = ({ at }: { at: string }) => <Badge tone={isUrgent(at) ? 'warm' : 'bright'} icon="timer">{timeLeft(at)}</Badge>;
const amountOf = (o: Pick<Opportunity, 'quantity' | 'unit' | 'amount'>) => `${formatNumber(o.quantity)} ${o.unit} • ${formatDzd(o.amount)}`;

/* ---------- Opportunities ---------- */
export function OpportunitiesPage() {
  const query = useGet<Opportunity[]>('/baker/opportunities', { every: 20_000 });
  return (
    <>
      <PageHead title="Order Opportunities" note="Pastry orders matched to your specialties." end={query.data?.length ? <CountDot>{query.data.length}</CountDot> : undefined} />
      <Loaded query={query} loading={<LoadingRows className="h-56" />}>
        {(rows) => rows.length ? (
          <ul className="grid gap-4 lg:grid-cols-2">
            {rows.map((o) => (
              <li key={o.id} className="card flex flex-col gap-4 p-4">
                <div className="flex gap-3"><Photo src={o.imageUrl} alt="" className="size-20 shrink-0 rounded-card" /><div className="min-w-0">{o.bestMatch && <Badge tone="warning" className="mb-1">Best Match</Badge>}<h2 className="text-lg font-bold">{o.item}</h2><p className="text-base font-semibold text-primary">{amountOf(o)}</p></div></div>
                <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-md"><span className="flex items-center gap-1.5 font-semibold"><Icon name="calendar_today" className="text-orange" />Due: {formatDay(o.deadlineAt)} ({timeLeft(o.deadlineAt)})</span><span className="text-2sm text-muted">{o.area}</span></div>
                <p className="flex items-center gap-1.5 px-1 text-2sm text-muted"><Icon name="timer" className="size-4" />Answer before {formatDateTime(o.respondBy)}</p>
                <ButtonLink href={`/opportunities/${o.id}`} size="touch" icon="visibility" className="mt-auto">Open & Listen in Darija</ButtonLink>
              </li>
            ))}
          </ul>
        ) : <Empty icon="shopping_bag" title="No new orders right now" className="card" action={<ButtonLink href="/profile" variant="outline">Check my availability</ButtonLink>}>We tell you as soon as an order fits your kitchen.</Empty>}
      </Loaded>
    </>
  );
}

/* ---------- One order: explanation, details, questions ---------- */
function Details({ order }: { order: BakerOrder }) {
  const lines = ([['Size/Weight', order.sizeWeight], ['Flavors & Fillings', [order.flavors, order.fillings].filter(Boolean).join(', ')], ['Colors & Decor', [order.colors, order.decorations].filter(Boolean).join(', ')], ['Requirements', order.requirements], ['Instructions', order.instructions]] as const).filter(([, value]) => value);
  const photos = order.attachments.filter((file) => file.type === 'photo');
  return (
    <Card className="p-4">
      <h2 className="mb-4 text-lg font-bold">Original Customer Order</h2>
      <dl className="grid grid-cols-2 gap-4 px-2 text-base"><Fact label="Item">{order.item}</Fact><Fact label="Your Quantity">{formatNumber(order.quantity)} {order.unit}</Fact><Fact label="You Receive"><span className="text-primary">{formatDzd(order.amount)}</span></Fact><Fact label="Deadline"><span className="text-orange">{formatDateTime(order.deadlineAt)}</span></Fact>
        <Fact label={order.fulfilment === 'delivery' ? 'Delivery to' : 'Pickup'}>{order.address ? `${order.address}, ${order.area}` : order.fulfilment === 'delivery' ? order.area : 'At your kitchen'}</Fact>
        {order.phone && <Fact label="Customer"><a href={`tel:${order.phone}`} className="text-primary underline underline-offset-4">{order.customer} {formatPhone(order.phone)}</a></Fact>}
      </dl>
      {lines.length > 0 && <div className="mt-4 flex flex-col gap-2 border-t border-line/50 pt-4 text-md">{lines.map(([label, value]) => <p key={label}><b>{label}:</b> <span className="text-muted">{value}</span></p>)}</div>}
      {photos.length > 0 && <div className="mt-4"><p className="mb-2 text-2sm text-muted">Customer Reference Photo</p><div className="grid gap-2">{photos.map((file) => <a key={file.id} href={file.url} target="_blank" rel="noreferrer"><Photo src={file.url} alt={file.name} className="h-40 w-full rounded-card border border-line" /></a>)}</div></div>}
      {order.attachments.filter((file) => file.type === 'document').map((file) => <a key={file.id} href={file.url} target="_blank" rel="noreferrer" className="mt-3 flex min-h-12 items-center gap-2 rounded-control bg-tonal px-4 text-sm font-semibold"><Icon name="download" />{file.name}</a>)}
    </Card>
  );
}
function AskCard({ order, say }: { order: BakerOrder; say: (text: string) => void }) {
  const [text, setText] = useState('');
  const [answer, setAnswer] = useState<string>();
  const ask = (question: string) => {
    if (!question.trim()) return;
    const reply = answerBaker(question, factsOf(order));
    setAnswer(reply);
    setText('');
    say(reply);
  };
  const mic = useDictation(ask);
  return (
    <Card className="p-4">
      <h2 className="mb-3 text-lg font-bold">Ask About This Order (Darija)</h2>
      <div className="mb-3 flex flex-col items-start gap-2">{['Ch7al men haba khasni nwajed?', 'Wa9tach khasni nsellem la commande?'].map((question) => <button key={question} type="button" onClick={() => ask(question)} className="min-h-11 rounded-full bg-tonal px-4 text-left text-2sm font-semibold hover:bg-tonal-soft">“{question}”</button>)}</div>
      {answer && <p role="status" lang="ar-Latn" className="mb-3 rounded-card border-2 border-ai p-4 text-base"><Rich text={answer} /></p>}
      <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); ask(text); }}>
        <Input label="Your question" hideLabel wrapperClass="flex-1" value={text} maxLength={300} placeholder={mic.listening ? 'Rani nesma3…' : 'Type or speak in Darija...'} onChange={(event) => setText(event.target.value)} />
        {mic.supported && !text ? <Button variant="ai" size="touch" aria-label={mic.listening ? 'Stop listening' : 'Speak your question'} aria-pressed={mic.listening} onClick={mic.toggle} className={cn(mic.listening && 'animate-pulse')}><Icon name="mic" className="size-6" /></Button> : <Button type="submit" variant="ai" size="touch" aria-label="Send"><Icon name="send" className="size-6" /></Button>}
      </form>
    </Card>
  );
}
function OrderBody({ order, back }: { order: BakerOrder; back: string }) {
  const me = useUser();
  const router = useRouter();
  const client = useQueryClient();
  const speech = useSpeech();
  const [rate, setRate] = useState(1);
  const [key] = useState(newKey);
  const [dialog, setDialog] = useState<'accept' | 'decline' | null>(null);
  const [reason, setReason] = useState<string>(DECLINE_REASONS[0]);
  const text = explainOrder(firstName(me.fullName), factsOf(order));
  const path = `/baker/orders/${order.id}`;
  const accept = useSend(() => post<BakerOrder>(`${path}/accept`, {}, `a-${key}`), {
    refreshes: RELATED, done: 'Order accepted. Now send a sample photo.', onSuccess: (fresh) => { client.setQueryData([path], fresh); speech.stop(); router.push(`/orders/${order.id}/sample`); }, onError: () => setDialog(null),
  });
  const decline = useSend((body: object) => post(`${path}/decline`, body, `d-${key}`), { refreshes: RELATED, done: 'Declined. We ask another bakery.', onSuccess: () => { speech.stop(); router.push('/opportunities'); } });
  useHelpOrder(order);
  const pending = order.response === 'pending';
  return (
    <>
      <PageHead title="Order Details" back={back} note={`Order #${order.code} • ${order.area}`} end={order.response === 'accepted' ? <ProductionBadge status={order.productionStatus} /> : undefined} />
      <div className="flex flex-col gap-4">
        {speech.supported && <Button variant="ai" size="touch" icon="volume_up" className="min-h-16 text-lg" onClick={() => speech.speak(text, rate)}>Listen to Order Explanation</Button>}
        <DarijaPlayer text={text} speech={speech} rate={rate} onRate={setRate} />
        <Details order={order} />
        <AskCard order={order} say={(answer) => speech.speak(answer, rate)} />
        {pending ? (
          <>
            <p className="flex items-center justify-center gap-1.5 text-2sm text-muted"><Icon name="timer" className="size-4" />Answer before {formatDateTime(order.respondBy)}</p>
            <div className="grid grid-cols-2 gap-3"><Button variant="danger" size="touch" icon="close" className="border-2" onClick={() => setDialog('decline')}>Decline</Button><Button size="touch" icon="check" busy={accept.isPending} onClick={() => (needsConfirm(me) ? setDialog('accept') : accept.mutate(undefined))}>Accept Order</Button></div>
          </>
        ) : order.response === 'accepted' ? <StatusCard order={order} plain /> : <p className="card p-4 text-center text-md">This offer is closed.</p>}
      </div>
      {dialog === 'accept' && <Confirm title="Accept this order?" action="Yes, accept" busy={accept.isPending} onConfirm={() => accept.mutate(undefined)} onClose={() => setDialog(null)}><p className="text-base">{amountOf(order)}, ready by <b>{formatDateTime(order.deadlineAt)}</b>.</p></Confirm>}
      {dialog === 'decline' && (
        <Dialog title="Why do you decline?" onClose={() => setDialog(null)}>
          <div className="flex flex-col gap-2">{DECLINE_REASONS.map((option) => <Chip key={option} active={reason === option} onClick={() => setReason(option)} className="min-h-12 justify-start rounded-control px-4 text-md">{option}</Chip>)}</div>
          <Button variant="danger" size="touch" busy={decline.isPending} onClick={() => { const body = declineSchema.safeParse({ reason }); if (body.success) decline.mutate(body.data); }}>Decline this order</Button>
        </Dialog>
      )}
    </>
  );
}
export function OrderPage({ id, offer }: { id: string; offer?: boolean }) {
  const query = useGet<BakerOrder>(`/baker/orders/${id}`);
  return <Loaded query={query} loading={<LoadingRows className="h-40" />}>{(order) => <OrderBody order={order} back={offer ? '/opportunities' : '/orders'} />}</Loaded>;
}

/* ---------- Active orders ---------- */
function StatusCard({ order, plain }: { order: BakerOrder; plain?: boolean }) {
  const me = useUser();
  const client = useQueryClient();
  const speech = useSpeech();
  const [next, setNext] = useState<ProductionStatus | null>(null);
  const [note, setNote] = useState('');
  const path = `/baker/orders/${order.id}`;
  /** Writes one order into the list and into its own page. */
  const write = (change: Partial<BakerOrder>) => {
    client.setQueryData<BakerOrder>([path], (cache) => cache && { ...cache, ...change });
    client.setQueryData<Page<BakerOrder>>([ACTIVE_ORDERS], (cache) => cache && { ...cache, data: cache.data.map((o) => (o.id === order.id ? { ...o, ...change } : o)) });
  };
  const update = useSend((status: ProductionStatus) => post<BakerOrder>(`${path}/status`, { status, note, version: order.version }), {
    refreshes: RELATED,
    onSuccess: (fresh) => { write(fresh); setNote(''); toast(`${PRODUCTION_STATUSES[fresh.productionStatus]}. The customer can see it.`); },
    onError: () => write({ productionStatus: order.productionStatus }),
  });
  const send = (status: ProductionStatus) => { setNext(null); write({ productionStatus: status }); update.mutate(status); };
  const choose = (status: ProductionStatus) => {
    if (status === order.productionStatus) return;
    if (status === 'in_progress' && !order.canStart) return toast('The customer must approve your sample before you start.', 'danger');
    if (needsConfirm(me) || status === 'delivered') setNext(status);
    else send(status);
  };
  const waiting = order.samples[0]?.status === 'awaiting_review';
  const finished = order.productionStatus === 'delivered';
  return (
    <Card className="flex flex-col gap-3 p-4">
      {!plain && (
        <>
          <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0 flex-1"><p className="text-2sm text-muted">Order #{order.code} • {order.customer}</p><h2 className="text-lg font-bold"><Link href={`/orders/${order.id}`} className="hover:underline">{formatNumber(order.quantity)} {order.item}</Link></h2></div><Due at={order.deadlineAt} /></div>
          {speech.supported && <Button variant="tonal" size="touch" className="min-h-12" icon={speech.state === 'playing' ? 'close' : 'volume_up'} onClick={() => (speech.state === 'playing' ? speech.stop() : speech.speak(explainOrder(firstName(me.fullName), factsOf(order))))}>{speech.state === 'playing' ? 'Stop' : 'Listen in Darija'}</Button>}
        </>
      )}
      {finished ? <p className="flex items-center gap-2 rounded-control bg-success p-3 font-semibold text-on-success"><Icon name="check_circle" />Delivered. {formatDzd(order.amount)}</p> : (
        <div role="group" aria-label={`Status of ${order.item}`}><p className="mb-1.5 text-2sm text-muted">Order Status:</p>
          <div className="grid grid-cols-2 gap-2">
            {keysOf(PRODUCTION_STATUSES).slice(0, 4).map((status) => {
              const on = status === order.productionStatus;
              const possible = on || canMoveTo(order.productionStatus, status);
              return <button key={status} type="button" aria-pressed={on} disabled={!possible || update.isPending} onClick={() => choose(status)} className={cn('min-h-12 rounded-control border px-2 text-2sm font-semibold transition-colors', on ? 'border-primary bg-primary text-white' : possible ? 'border-line hover:bg-tonal-soft' : 'border-line/40 text-muted')}>{PRODUCTION_STATUSES[status]}</button>;
            })}
          </div>
        </div>
      )}
      {order.productionStatus === 'ready_for_delivery' && <Button size="touch" icon="local_shipping" busy={update.isPending} onClick={() => choose('delivered')}>I delivered it</Button>}
      {!finished && !order.canStart && (waiting
        ? <p className="flex items-center gap-2 rounded-control bg-warning p-3 text-2sm font-semibold text-on-warning"><Icon name="timer" />The customer is looking at your sample.</p>
        : <ButtonLink href={`/orders/${order.id}/sample`} variant={order.samples.length ? 'ai' : 'tonal'} size="touch" icon="add_a_photo">{order.samples.length ? 'Send a New Sample' : 'Send Sample Photo'}</ButtonLink>)}
      {next && (
        <Confirm title={next === 'delivered' ? 'Did the customer receive it?' : `Change to “${PRODUCTION_STATUSES[next]}”?`} action="Yes" onConfirm={() => send(next)} onClose={() => setNext(null)}>
          <p className="mb-3 text-base">{formatNumber(order.quantity)} {order.item}. The customer sees this at once.{next === 'delivered' && ' You cannot change it afterwards.'}</p>
          <Input label="Message for the customer (optional)" value={note} maxLength={300} placeholder="e.g. Baking is finished, packing now" onChange={(event) => setNote(event.target.value)} />
        </Confirm>
      )}
    </Card>
  );
}
export function OrdersPage() {
  const [done, setDone] = useState(false);
  const query = useGet<Page<BakerOrder>>(ACTIVE_ORDERS, { every: 20_000 });
  const completed = usePages<BakerOrder>(done ? '/baker/orders?filter=completed' : null);
  return (
    <>
      <PageHead title={done ? 'Completed Orders' : 'Active Orders'} note={done ? 'Everything you delivered.' : 'Tap a status button to update your progress.'} end={!done && query.data?.total ? <CountDot>{query.data.total}</CountDot> : undefined} />
      <div className="mb-4 flex gap-2"><Chip active={!done} className="min-h-11 px-5" onClick={() => setDone(false)}>Active</Chip><Chip active={done} className="min-h-11 px-5" onClick={() => setDone(true)}>Completed</Chip></div>
      {done ? (
        <LoadedPages query={completed} empty={<Empty icon="check_circle" title="Nothing delivered yet" className="card" />}>
          {(rows) => <ul className="card divide-y divide-line/40">{rows.map((o) => <li key={o.id}><Link href={`/orders/${o.id}`} className="flex items-center gap-3 p-4 hover:bg-tonal-soft"><span className="min-w-0 flex-1"><span className="block text-2sm text-muted">#{o.code} • {o.customer} • {formatDay(o.deadlineAt)}</span><b className="block">{formatNumber(o.quantity)} {o.item}</b></span><b className="text-primary">{formatDzd(o.amount)}</b></Link></li>)}</ul>}
        </LoadedPages>
      ) : (
        <Loaded query={query} loading={<LoadingRows className="h-64" />}>
          {({ data }) => data.length ? <div className="grid items-start gap-4 lg:grid-cols-2">{data.map((order) => <StatusCard key={order.id} order={order} />)}</div> : <Empty icon="receipt_long" title="No active orders" className="card" action={<ButtonLink href="/opportunities">See new orders</ButtonLink>}>Orders you accept appear here.</Empty>}
        </Loaded>
      )}
    </>
  );
}

/* ---------- Samples ---------- */
const SAMPLE_LOOK = { approved: ['bright', 'check_circle', 'Approved'], needs_modification: ['warm', 'edit_note', 'Needs Modification'], rejected: ['warm', 'cancel', 'Rejected'], awaiting_review: ['warning', 'timer', 'Awaiting Review'] } as const;
const History = ({ sample, item }: { sample: SampleView; item: string }) => {
  const [tone, icon, label] = SAMPLE_LOOK[sample.status];
  return <li className="card flex gap-3 p-4"><Photo src={sample.mediaType === 'photo' ? sample.mediaUrl : null} alt="" className="size-20 shrink-0 rounded-card" /><div className="min-w-0"><Badge tone={tone} icon={icon} className="mb-1">{label}</Badge><h3 className="font-semibold">Sample #{sample.revision} — {sample.title || item}</h3>{(sample.customerNote || sample.caption) && <p className="text-md text-muted">“{sample.customerNote || sample.caption}”</p>}</div></li>;
};
export function SamplePage({ id }: { id: string }) {
  const path = `/baker/orders/${id}`;
  const query = useGet<BakerOrder>(path, { every: 20_000 });
  const client = useQueryClient();
  useHelpOrder(query.data);
  const [media, setMedia] = useState<MediaView | null>(null);
  const [caption, setCaption] = useState('');
  const submit = useSend((body: object) => post<BakerOrder>(`${path}/samples`, body), { refreshes: RELATED, done: 'Sent. We tell you when the customer answers.', onSuccess: (fresh) => { client.setQueryData([path], fresh); setMedia(null); setCaption(''); } });
  return (
    <Loaded query={query}>
      {(order) => {
        const latest = order.samples[0];
        const open = order.response === 'accepted' && (!latest || latest.status === 'needs_modification' || latest.status === 'rejected');
        return (
          <>
            <PageHead title="Sample Submission" back="/orders" note={`Order #${order.code} • ${formatNumber(order.quantity)} ${order.item}`} />
            {open ? (
              <Card className="mb-5 flex flex-col gap-3 p-4">
                <h2 className="text-lg font-bold">{latest ? 'Send a Revised Sample' : 'Show Your Work to Customer'}</h2>
                {latest?.customerNote ? <p className="rounded-control bg-warning-warm p-3 text-md text-on-warning"><b>The customer says:</b> “{latest.customerNote}”</p> : <p className="text-md text-muted">Take a clear photo or short video before packing the whole order.</p>}
                {media ? <div className="relative"><Photo src={media.url} video={media.type === 'video'} alt="Your sample" className="h-56 w-full rounded-card" /><IconButton name="close" label="Choose another one" onClick={() => setMedia(null)} className="absolute top-2 right-2 bg-surface" /></div>
                  : <div className="grid grid-cols-2 gap-3"><UploadButton label="Add Photo" accept={IMAGE_TYPES} onUploaded={setMedia} className="min-h-20 border-primary bg-tonal" /><UploadButton label="Add Video" icon="videocam" accept={VIDEO_TYPES} onUploaded={setMedia} className="min-h-20" /></div>}
                <Textarea label="Message (optional)" rows={2} value={caption} maxLength={300} placeholder="e.g. Test batch with crushed pistachio" onChange={(event) => setCaption(event.target.value)} />
                <Button size="touch" icon="send" disabled={!media} busy={submit.isPending} onClick={() => { const body = sampleSchema.safeParse({ mediaId: media?.id, caption }); if (body.success) submit.mutate(body.data); }}>Submit Sample to Customer</Button>
              </Card>
            ) : order.canStart ? (
              <div className="mb-5 flex flex-col gap-3 rounded-panel bg-success p-4 text-on-success"><p className="flex items-center gap-2 text-lg font-bold"><Icon name="check_circle" className="size-6" />Your sample is approved</p><p>You can start baking the full order.</p><ButtonLink href="/orders" size="touch">Go to my orders</ButtonLink></div>
            ) : order.response === 'accepted' ? <p className="mb-5 flex gap-3 rounded-panel bg-warning p-4 font-semibold text-on-warning"><Icon name="timer" className="size-6" />The customer is looking at your sample. You do not need to do anything now.</p> : <p className="card mb-5 p-4">Accept this order first.</p>}
            <h2 className="mb-3 text-lg font-bold">Sample Status History</h2>
            {order.samples.length ? <ul className="flex flex-col gap-3">{order.samples.map((sample) => <History key={sample.id} sample={sample} item={order.item} />)}</ul> : <Empty icon="photo_camera" title="No samples yet" className="card py-8" />}
          </>
        );
      }}
    </Loaded>
  );
}
