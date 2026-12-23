'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  plural, LEVELS, formatDzd, formatNumber, keysOf, type passwordSchema, pinSchema, replySchema, timeAgo,
  type BakerDashboard, type Earnings, type Insights, type Me, type Reputation, type ReviewView,
} from '@delica/shared';
import { BakerSignupForm, ForgotForm, LoginForm } from '@delica/ui/auth';
import { DisputeList, DisputeView } from '@delica/ui/disputes';
import { useUser } from '@delica/ui/guard';
import { Notifications } from '@delica/ui/notifications';
import { PasswordForm } from '@delica/ui/password-form';
import { Avatar, Badge, Button, ButtonLink, Card, Chip, Empty, Fact, Icon, Input, Loaded, LoadedPages, LoadingRows, Photo, Progress, Skeleton, Switch, type IconName } from '@delica/ui';
import { api } from '@delica/ui/api';
import { useGet, usePages, useSend, useSession } from '@delica/ui/data';
import { useForm } from '@delica/ui/form';
import { useSpeech } from '@/lib/speech';
import { cn, firstName, safeNext } from '@delica/ui/utils';
import { HelpProvider } from './help';
import { isSimple } from './shell';
import { BigLink, PageHead } from './ui';

const change = (value: number | null) => value === null ? 'First month' : `${value >= 0 ? '+' : ''}${value}%`;

/* ---------- Sign in ---------- */
const COPY = {
  login: { title: 'Delica', note: 'Welcome back to your kitchen', card: 'Sign In', other: 'First time using Delica?', link: ['/signup', 'Create New Account', 'person_add'], explain: 'Dirri numéro ta3 téléphone w el PIN ta3k, w men b3d dirri Sign In. Ila ma 3andekch compte, dirri Create New Account.' },
  signup: { title: 'Create Account', note: 'For independent pastry owners', card: undefined, other: 'Already have an account?', link: ['/login', 'Sign In Instead', 'login'], explain: 'Kteb smiytek, numéro ta3 téléphone, el wilaya, w khtar PIN ta3 arb3a arqam li ma tensihch.' },
  forgot: { title: 'New PIN', note: 'We send a code to your phone', card: undefined, other: 'Do you remember your PIN?', link: ['/login', 'Sign In Instead', 'login'], explain: 'Kteb numéro ta3 téléphone. Nb3atoulek code fi SMS. Kteb el code w khtar PIN jdid.' },
} as const;
export function AuthPage({ mode }: { mode: keyof typeof COPY }) {
  const router = useRouter();
  const copy = COPY[mode];
  const open = () => router.replace(mode === 'signup' ? '/onboarding' : safeNext(new URLSearchParams(location.search).get('next'), '/'));
  const [href, label, icon] = copy.link;
  return (
    <HelpProvider signedIn={false}>
      <main className="mx-auto max-w-[460px] px-4 pt-6 pb-28 md:pt-16">
        <PageHead logo title={copy.title} note={copy.note} explain={copy.explain} />
        <Card className="mb-4 p-4">{copy.card && <h2 className="mb-3 text-xl font-bold">{copy.card}</h2>}
          {mode === 'login' ? <LoginForm area="baker" action="Sign In to My Kitchen" onDone={open} /> : mode === 'signup' ? <BakerSignupForm onDone={open} /> : <ForgotForm area="baker" onDone={() => router.replace('/login')} />}
        </Card>
        <Card className="p-4 text-center"><p className="mb-2">{copy.other}</p><ButtonLink href={href} variant="tonal" size="touch" icon={icon} className="w-full border-2 border-primary text-primary">{label}</ButtonLink></Card>
        <p className="mt-6 text-center text-sm text-muted">Do you want to order pastries? <a href={process.env.MARKETPLACE_URL} className="font-semibold text-primary underline underline-offset-4">Go to the customer site</a></p>
      </main>
    </HelpProvider>
  );
}

/* ---------- Home ---------- */
export function DashboardPage() {
  const me = useUser();
  const business = me.business!;
  const query = useGet<BakerDashboard>('/baker/dashboard', { every: 30_000 });
  if (isSimple(me)) {
    return (
      <>
        <PageHead title={business.name} end={<ButtonLink href="/more" variant="outline" size="touch" icon="settings">Settings</ButtonLink>} />
        <Loaded query={query} loading={<LoadingRows className="h-24" />}>{(d) => (
          <div className="flex flex-col gap-4">
            <BigLink tone="solid" href="/opportunities" icon="shopping_bag" title={d.opportunities ? `${d.opportunities} New ${d.opportunities === 1 ? 'Order' : 'Orders'}` : 'No New Orders'} note={d.opportunities ? 'Tap to listen & accept' : 'We tell you when one arrives'} />
            <BigLink tone="strong" href="/orders" icon="receipt_long" title={`${d.active} Active ${d.active === 1 ? 'Order' : 'Orders'}`} note="Tap to update baking status" />
            <BigLink href="/earnings" icon="payments" iconClass="text-green" title={formatDzd(d.monthEarnings)} note="Your earnings this month" />
            <BigLink href="/portfolio" icon="add_a_photo" iconClass="text-ai" title="Add Pastry Photo" />
          </div>
        )}</Loaded>
      </>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-center gap-3"><Avatar src={business.avatarUrl} name={business.name} className="size-14" /><div className="min-w-0 flex-1"><p className="text-2sm text-muted">Sabah el khir,</p><h1 className="truncate text-xl font-bold">{business.name}</h1></div>
        <Link href="/notifications" aria-label={me.unread ? `Notifications, ${me.unread} new` : 'Notifications'} className="relative flex size-14 items-center justify-center rounded-full border border-line bg-surface hover:bg-tonal-soft"><Icon name="notifications" className="size-6" />{me.unread > 0 && <span className="absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-full bg-ai text-[11px] font-bold text-white">{Math.min(me.unread, 9)}</span>}</Link></header>
      <Link href="/reputation" className="card flex items-center gap-3 p-4 hover:bg-tonal-soft"><span className="flex size-12 items-center justify-center rounded-control border border-line bg-tonal text-primary"><Icon name="workspace_premium" className="size-6" /></span><span className="flex-1"><span className="block text-2sm text-muted">Reputation Level</span><b className="text-lg">{LEVELS[business.level]} Baker</b></span><span className="flex items-center gap-1 rounded-full bg-tonal px-3 py-1.5 font-semibold text-primary"><Icon name="star_fill" />{business.ratingAvg ? business.ratingAvg.toFixed(1) : 'New'}</span></Link>
      <Loaded query={query} loading={<><Skeleton className="h-26 rounded-panel" /><div className="grid grid-cols-2 gap-3"><Skeleton className="h-34 rounded-panel" /><Skeleton className="h-34 rounded-panel" /></div><Skeleton className="h-26 rounded-panel" /></>}>{(d) => (
        <>
          <Link href="/opportunities" className="flex items-center gap-3 rounded-panel bg-primary p-4 text-white hover:bg-primary-hover"><span className="flex size-12 shrink-0 items-center justify-center rounded-control bg-ai"><Icon name="shopping_bag" className="size-7" /></span><span className="flex-1"><b className="block text-lg">{d.opportunities ? `${d.opportunities} New Order ${d.opportunities === 1 ? 'Opportunity' : 'Opportunities'}` : 'No new orders right now'}</b><span className="text-md opacity-90">{d.opportunities ? 'Tap to listen in Darija & accept' : 'We tell you as soon as one fits you'}</span></span><Icon name="chevron_right" className="size-7" /></Link>
          <div className="grid grid-cols-2 gap-3">
            {([['/orders', 'storefront', d.active, 'Active Orders', 'text-ai'], ['/earnings', 'check_circle', d.completed, 'Completed', 'text-green']] as const).map(([href, icon, value, label, color]) => (
              <Link key={href} href={href} className="card p-4 hover:bg-tonal-soft"><span className="flex justify-between"><Icon name={icon} className={cn('size-7', color)} /><Icon name="chevron_right" className="text-muted" /></span><b className="mt-2 block text-3xl">{formatNumber(value)}</b><span className="text-base">{label}</span></Link>
            ))}
          </div>
          <Card className="flex items-center justify-between gap-3 p-4"><div><p className="text-2sm text-muted">This Month Earnings</p><p className="text-2xl font-bold text-primary">{formatDzd(d.monthEarnings)}</p><p className={cn('text-2sm font-semibold', (d.monthChange ?? 0) < 0 ? 'text-orange' : 'text-green')}>{change(d.monthChange)}{d.monthChange !== null && ' from last month'}</p></div><ButtonLink href="/earnings" variant="tonal" size="touch" icon="bar_chart" className="min-h-12">Details</ButtonLink></Card>
        </>
      )}</Loaded>
    </div>
  );
}

/* ---------- Feedback ---------- */
function ReviewCard({ review }: { review: ReviewView }) {
  const [editing, setEditing] = useState(!review.reply);
  const form = useForm(replySchema, { reply: review.reply ?? '' });
  const send = useSend((reply: string) => api<ReviewView>(`/baker/reviews/${review.id}/reply`, { method: 'PUT', body: { reply } }), {
    done: 'Your reply is public.', refreshes: ['/baker/reviews'], onError: (error) => { setEditing(true); return form.fail(error); },
  });
  return (
    <li className="card p-4">
      <div className="mb-3 flex items-start justify-between gap-3"><div><b className="block font-semibold">{review.customer}</b><Badge tone="bright" icon="verified" className="mt-1">Verified Purchase</Badge></div><span className="flex items-center gap-1 text-base font-semibold"><Icon name="star_fill" className="text-primary" />{review.rating.toFixed(1)}</span></div>
      {review.photos.length > 0 && <div className={cn('mb-3 grid gap-2', review.photos.length > 1 && 'grid-cols-2')}>{review.photos.map((url) => <Photo key={url} src={url} alt={`Photo by ${review.customer}`} className="h-36 w-full rounded-card" />)}</div>}
      <p className="text-base">“{review.body}”</p><p className="mt-1 text-xs text-muted">{timeAgo(review.createdAt)}</p>
      <div className="mt-3 border-t border-line/50 pt-3">
        {editing ? (
          <form noValidate className="flex items-start gap-2" onSubmit={(event) => { event.preventDefault(); const body = form.check(); if (body) { setEditing(false); send.mutate(body.reply); } }}>
            <Input {...form.field('reply')} label="Your Public Reply" wrapperClass="flex-1" placeholder="Thank the customer..." maxLength={500} /><Button type="submit" size="touch" busy={send.isPending} className="mt-[1.6rem]">Send</Button>
          </form>
        ) : <div className="flex items-start justify-between gap-2 rounded-control bg-tonal p-3"><p className="text-md"><b className="block text-2sm text-muted">Your Public Reply</b>{form.values.reply}</p><Button variant="text" size="sm" onClick={() => setEditing(true)}>Edit</Button></div>}
      </div>
    </li>
  );
}
function InsightsTab() {
  const query = useGet<Insights>('/baker/insights');
  const speech = useSpeech();
  return (
    <Loaded query={query}>
      {(data) => {
        const label = (positive: number, aspect: string) => `${positive}% ${aspect === 'Punctuality' ? 'On-Time' : 'Positive'}`;
        const best = data.aspects.filter((a) => a.positive >= 80).slice(0, 3).map((a) => a.label);
        const weak = data.aspects.filter((a) => a.positive < 70).slice(0, 2).map((a) => a.label);
        const darija = !data.aspects.length ? 'Mazal ma kanch avis kafi. Ki yektbou les clients, nlakhasoulek hna.' : `${best.length ? `Les clients 3ajebhom bezaf: ${best.join(', ')}.` : ''} ${weak.length ? `Rahom yetelbou t7assni chwiya: ${weak.join(', ')}.` : 'Ma kanch mochkil yet3awed. Kemmli hakda!'}`;
        return (
          <div className="flex flex-col gap-4">
            <Card className="border-2 border-ai p-4"><div className="mb-2 flex items-center justify-between gap-2"><h2 className="flex items-center gap-2 text-lg font-bold text-ai"><Icon name="auto_awesome" className="size-6" />AI Customer Summary</h2><span className="text-xs font-semibold">{plural(data.reviews, 'review')}</span></div><p className="mb-3 text-base">“{data.summary}”</p>
              {speech.supported && <Button variant="ai" size="touch" className="w-full" icon={speech.state === 'playing' ? 'close' : 'volume_up'} onClick={() => (speech.state === 'playing' ? speech.stop() : speech.speak(darija))}>{speech.state === 'playing' ? 'Stop' : 'Listen to Summary in Darija'}</Button>}</Card>
            {data.aspects.length > 0 && <Card className="p-4"><h2 className="mb-3 text-lg font-bold">What Customers Mention Most</h2><ul className="flex flex-col gap-2">{data.aspects.map((a) => <li key={a.label} className="flex min-h-12 items-center justify-between rounded-control bg-field px-3"><span>{a.label} <span className="text-2sm text-muted">({a.mentions})</span></span><Badge tone={a.positive >= 90 ? 'bright' : 'warm'}>{label(a.positive, a.label)}</Badge></li>)}</ul></Card>}
          </div>
        );
      }}
    </Loaded>
  );
}
export function FeedbackPage() {
  const [insights, setInsights] = useState(false);
  const reviews = usePages<ReviewView>('/baker/reviews');
  const rating = useUser().business!.ratingAvg;
  return (
    <>
      <PageHead title="Customer Feedback" back="/more" note={rating ? `${rating.toFixed(1)} ★ Average (${plural(reviews.total, 'review')})` : 'No reviews yet'} />
      <div role="group" aria-label="Show" className="mb-4 grid grid-cols-2 gap-1 rounded-card border border-line bg-tonal p-1">{([['Reviews', 'reviews', false], ['AI Insights', 'auto_awesome', true]] as const).map(([label, icon, value]) => <button key={label} type="button" aria-pressed={insights === value} onClick={() => setInsights(value)} className={cn('flex min-h-13 items-center justify-center gap-2 rounded-control font-semibold', insights === value && 'bg-primary text-white')}><Icon name={icon} />{label}</button>)}</div>
      {insights ? <InsightsTab /> : <LoadedPages query={reviews} empty={<Empty icon="reviews" title="No reviews yet" className="card">Customers can write one after a delivery.</Empty>}>{(rows) => <ul className="flex flex-col gap-4">{rows.map((review) => <ReviewCard key={review.id} review={review} />)}</ul>}</LoadedPages>}
    </>
  );
}

/* ---------- Earnings ---------- */
export function EarningsPage() {
  const query = useGet<Earnings>('/baker/earnings');
  const percent = (value: number) => (value ? `${Math.round(value)}%` : 'None yet');
  return (
    <>
      <PageHead title="Earnings & Analytics" back="/more" note={query.data?.month ?? 'This month'} />
      <Loaded query={query} loading={<LoadingRows className="h-40" />}>
        {(e) => {
          const top = Math.max(1, ...e.trend.map((m) => m.amount));
          return (
            <div className="grid gap-4 lg:grid-cols-2">
              <section className="rounded-panel bg-primary p-6 text-white lg:col-span-2"><p className="text-2sm">This Month Total</p><p className="text-3xl font-bold">{formatDzd(e.total)}</p><p className="text-md opacity-90">{e.orders} {e.orders === 1 ? 'order' : 'orders'} completed • {change(e.change)}{e.change !== null && ` vs ${e.trend.at(-2)?.label}`}</p></section>
              <Card className="flex flex-col p-4"><h2 className="mb-4 text-lg font-bold">4-Month Earnings Trend</h2>
                <ul className="grid flex-1 grid-cols-4 items-end gap-3">{e.trend.map((m, i) => <li key={m.label} className="flex flex-col items-center gap-1 text-center"><span className="text-xs font-semibold">{m.amount >= 1000 ? `${Math.round(m.amount / 1000)}k` : m.amount}</span><span aria-hidden className={cn('w-full rounded-t-field', i === 3 ? 'bg-primary' : i === 2 ? 'bg-ai' : 'bg-tonal')} style={{ height: Math.max(4, (m.amount / top) * 110) }} /><span className={cn('text-2sm', i === 3 && 'font-bold text-primary')}>{m.label}</span><span className="sr-only">{formatDzd(m.amount)}</span></li>)}</ul></Card>
              <Card className="p-4"><h2 className="mb-4 text-lg font-bold">Your Quality Scores</h2>
                <dl className="grid grid-cols-2 gap-5 px-2 text-xl font-bold"><Fact label="Average Rating">{e.scores.rating ? `${e.scores.rating.toFixed(1)} ★` : 'None yet'}</Fact><Fact label="Completion Rate"><span className="text-green">{percent(e.scores.completion)}</span></Fact><Fact label="Punctuality"><span className={e.scores.punctuality >= 90 ? 'text-green' : 'text-orange'}>{percent(e.scores.punctuality)}</span></Fact><Fact label="Reliability">{percent(e.scores.reliability)}</Fact></dl>
                <p className="mt-4 flex items-center justify-between rounded-control bg-success-bright p-3 text-on-success"><span>Customer Satisfaction</span><b className="text-xl">{e.scores.satisfaction === null ? 'None yet' : `${e.scores.satisfaction}%`}</b></p></Card>
              <p className="text-2sm text-muted lg:col-span-2">Customers pay you directly. These totals count every order you delivered.</p>
            </div>
          );
        }}
      </Loaded>
    </>
  );
}

/* ---------- Reputation ---------- */
export function ReputationPage() {
  const query = useGet<Reputation>('/baker/reputation');
  return (
    <>
      <PageHead title="Reputation Levels" back="/more" note={useUser().business!.name} />
      <Loaded query={query}>
        {(r) => (
          <div className="flex flex-col gap-4">
            <section className="rounded-panel border-2 border-line bg-tonal-soft p-5"><div className="mb-4 flex items-center gap-3"><Icon name="workspace_premium" className="size-9 text-primary" /><div className="flex-1"><p className="text-2sm">Current Level</p><p className="text-xl font-bold text-primary">{LEVELS[r.level]} Baker</p></div><div className="text-right"><p className="text-2sm">Score</p><p className="text-2xl font-bold text-primary">{r.score} / 100</p></div></div>
              <Progress value={r.score} label={`Score ${r.score} of 100`} className="h-3.5" /><p className="mt-2 flex justify-between text-2sm">{keysOf(LEVELS).map((level) => <span key={level} className={cn(level === r.level && 'font-bold text-primary')}>{LEVELS[level]}</span>)}</p></section>
            <Card className="p-4"><h2 className="mb-3 text-lg font-bold">{r.next ? `To Reach ${LEVELS[r.next]} Level` : 'How You Keep Your Level'}</h2>
              <ul className="flex flex-col gap-2">{r.criteria.map((c) => <li key={c.label} className={cn('flex min-h-12 items-center gap-2 rounded-control px-3 py-2', c.done ? 'bg-success-bright' : 'bg-warning-warm')}><Icon name={c.done ? 'check_circle' : 'timer'} className="size-6" /><span className="flex-1">{c.label}</span><span className="text-2sm font-semibold">{c.current}{c.done && <span className="sr-only">, done</span>}</span></li>)}</ul>
              <p className="mt-3 text-2sm text-muted">Our team checks every level change. Bakeries with a higher score are offered more orders.</p></Card>
          </div>
        )}
      </Loaded>
    </>
  );
}

/* ---------- More ---------- */
const LINKS: [href: string, icon: IconName, label: string][] = [['/profile', 'storefront', 'Business Profile Editor'], ['/feedback', 'reviews', 'Customer Feedback & AI Insights'], ['/earnings', 'bar_chart', 'Earnings & Analytics'], ['/reputation', 'workspace_premium', 'Reputation Levels'], ['/disputes', 'gavel', 'Reported Problems'], ['/security', 'lock', 'Change My PIN']];
const SIZES = [['normal', 'Normal'], ['large', 'Large'], ['extra', 'Extra']] as const;
export function MorePage() {
  const me = useUser();
  const router = useRouter();
  const session = useSession();
  const { simpleMode, textSize, confirmActions } = me.settings;
  /** The screen changes at once and goes back if saving fails. */
  const save = useSend((settings: Partial<Me['settings']>) => api<Me>('/me', { method: 'PATCH', body: { settings } }), {
    onSuccess: session.update, optimistic: { path: 'me', update: (cache: Me, settings) => ({ ...cache, settings: { ...cache.settings, ...settings } }) },
  });
  return (
    <>
      <PageHead title={simpleMode ? 'Settings' : 'More & Settings'} note="Alerts, accessibility options, and your kitchen tools." />
      <div className="flex flex-col gap-4">
        <section className="rounded-panel border-2 border-primary bg-tonal-soft p-4"><div className="flex items-center gap-3 border-b border-line/60 pb-4"><Icon name="accessibility_new" className="size-7 text-primary" /><div className="flex-1"><h2 className="text-lg font-bold">Simple Mode</h2><p className="text-md text-muted">Bigger buttons, larger text, extra confirmations</p></div><Button size="touch" className="min-h-12 rounded-full" aria-pressed={simpleMode} onClick={() => save.mutate({ simpleMode: !simpleMode })}>{simpleMode ? 'Turn Off' : 'Turn On'}</Button></div>
          <div className="flex flex-wrap items-center justify-between gap-2 py-3"><span id="text-size">Text Size</span><div role="group" aria-labelledby="text-size" className="flex gap-1.5">{SIZES.map(([value, label]) => <Chip key={value} active={textSize === value} className="min-h-11 rounded-control px-3" onClick={() => save.mutate({ textSize: value })}>{label}</Chip>)}</div></div>
          <div className="flex items-center justify-between gap-3"><span>Confirm before important actions</span><Switch label="Confirm before important actions" checked={confirmActions || simpleMode} disabled={simpleMode} onChange={(value) => save.mutate({ confirmActions: value })} /></div></section>
        <nav aria-label="Kitchen tools" className="card overflow-hidden py-2">{LINKS.map(([href, icon, label]) => <Link key={href} href={href} className="flex min-h-15 items-center gap-3 px-6 hover:bg-tonal-soft"><Icon name={icon} className="size-6 text-primary" /><span className="flex-1">{label}</span><Icon name="chevron_right" /></Link>)}</nav>
        <section><div className="mb-2 flex items-center justify-between"><h2 className="text-lg font-bold">Recent Notifications</h2><Link href="/notifications" className="flex min-h-11 items-center text-md font-semibold text-primary underline underline-offset-4">See all</Link></div><Notifications limit={3} /></section>
        <Button variant="outline" size="touch" icon="logout" onClick={() => void session.end().then(() => router.replace('/login'))}>Sign out, {firstName(me.fullName)}</Button>
      </div>
    </>
  );
}
export const NotificationsPage = () => <><PageHead title="Notifications" back="/more" note="Orders, samples and news" /><Notifications /></>;
export const DisputesPage = () => <><PageHead title="Reported Problems" back="/more" note="Answer calmly and quickly" /><DisputeList /></>;
export const DisputePage = ({ id }: { id: string }) => <><PageHead title="Reported Problem" back="/disputes" note="Only you, the customer and our team see this" /><DisputeView id={id} /></>;
export const SecurityPage = () => <><PageHead title="Change My PIN" back="/more" note="Do not share it with anyone" /><Card className="p-4"><PasswordForm pin check={pinSchema as unknown as typeof passwordSchema} /></Card></>;
