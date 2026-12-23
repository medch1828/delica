'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import {
  plural, AUDIENCES, announcementSchema, formatDate, formatDateTime, formatDzd, formatNumber,
  type AdminBusiness, type AdminCustomer, type Analytics, type AnnouncementView, type AuditView, type OrderSummary, type Page,
} from '@delica/shared';
import { ForgotForm, LoginForm } from '@delica/ui/auth';
import { useUser } from '@delica/ui/guard';
import { Logo } from '@delica/ui/logo';
import { PasswordForm } from '@delica/ui/password-form';
import { StageBadge } from '@delica/ui/status';
import { Badge, Button, Confirm, Empty, Icon, Input, Loaded, LoadedPages, LoadingRows, Select, Skeleton, Textarea, type Tone } from '@delica/ui';
import { api } from '@delica/ui/api';
import { useGet, usePages, useSend, useSession } from '@delica/ui/data';
import { useForm } from '@delica/ui/form';
import { cn, safeNext } from '@delica/ui/utils';
import { Info, Mono, Panel, Table, Td, useFilters } from './ui';

/* ---------- Announcements ---------- */
const NEWS = '/admin/announcements';
function Compose({ draft, onDone }: { draft: AnnouncementView | null; onDone: () => void }) {
  const lead = useUser().role === 'lead_admin';
  const form = useForm(announcementSchema, { audience: (draft?.audience ?? 'all_owners') as string, headline: draft?.headline ?? '', body: draft?.body ?? '' });
  const [sending, setSending] = useState<object | null>(null);
  const save = useSend((body: object) => api<AnnouncementView>(draft ? `${NEWS}/${draft.id}` : NEWS, { method: draft ? 'PUT' : 'POST', body }), {
    done: sending ? 'Announcement sent.' : 'Draft saved.', refreshes: ['/admin'], onSuccess: () => { form.reset({ audience: 'all_owners', headline: '', body: '' }); setSending(null); onDone(); }, onError: (error) => { setSending(null); return form.fail(error); },
  });
  const submit = (send: boolean) => { const body = form.check({ send }); if (body) { if (send) setSending(body); else save.mutate(body); } };
  const options = Object.entries(AUDIENCES).filter(([key]) => lead || key !== 'all_users');
  return (
    <section className="card p-5">
      <h2 className="mb-4 text-lg font-semibold">{draft ? 'Edit Draft' : 'Compose Platform Announcement'}</h2>
      <form noValidate className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); submit(true); }}>
        <div className="grid gap-3 sm:grid-cols-2"><Select {...form.field('audience')} label="Target Audience" options={options} /><div className="flex flex-col gap-1.5"><span className="field-label">Delivery Channel</span><p className="control flex items-center">In-App Notification</p></div></div>
        <Input {...form.field('headline')} label="Headline" maxLength={120} className="grey" placeholder="e.g., Ramadan & Eid Al-Fitr Capacity Registration Open" />
        <Textarea {...form.field('body')} label="Message Body" rows={5} maxLength={1000} placeholder="Write clear, actionable guidance for marketplace participants..." />
        <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">{draft && <Button size="sm" variant="text" className="mr-auto" onClick={onDone}>Stop editing</Button>}<Button size="sm" variant="quiet" busy={save.isPending && !sending} onClick={() => submit(false)}>Save Draft</Button><Button size="sm" type="submit">Send Announcement</Button></div>
      </form>
      {sending && <Confirm title="Send this announcement?" action="Send now" busy={save.isPending} onConfirm={() => save.mutate(sending)} onClose={() => setSending(null)}>“{form.values.headline}” goes to {AUDIENCES[form.values.audience as keyof typeof AUDIENCES].toLowerCase()} at once. You cannot take it back.</Confirm>}
    </section>
  );
}
export function AnnouncementsPage() {
  const list = usePages<AnnouncementView>(NEWS);
  const [draft, setDraft] = useState<AnnouncementView | null>(null);
  const [removing, setRemoving] = useState<AnnouncementView | null>(null);
  const remove = useSend((id: string) => api(`${NEWS}/${id}`, { method: 'DELETE' }), { done: 'Draft deleted.', refreshes: [NEWS], onSuccess: () => { if (draft?.id === removing?.id) setDraft(null); setRemoving(null); } });
  return (
    <div className="grid items-start gap-5 xl:grid-cols-2">
      <Compose key={draft?.id ?? 'new'} draft={draft} onDone={() => setDraft(null)} />
      <Panel title="Sent Announcements">
        <LoadedPages query={list} loading={<div className="p-4"><LoadingRows className="h-16" /></div>} empty={<Empty icon="campaign" title="Nothing sent yet" />}>
          {(rows) => <ul className="divide-y divide-line border-t border-line">{rows.map((a) => <li key={a.id} className="px-5 py-3.5"><div className="flex items-start justify-between gap-3"><h3 className="text-sm font-medium">{a.headline}</h3><Badge tone={a.status === 'sent' ? 'success' : 'warning'}>{a.status === 'sent' ? 'Delivered' : 'Draft'}</Badge></div>
            {a.status === 'sent' ? <p className="text-2sm text-muted">Sent to {AUDIENCES[a.audience]} ({formatNumber(a.recipients)}) • {formatDate(a.sentAt!)}{a.readRate !== null && ` • ${a.readRate}% Read Rate`}</p>
              : <p className="flex items-center gap-3 text-2sm text-muted">For {AUDIENCES[a.audience]}<Button size="sm" variant="text" onClick={() => setDraft(a)}>Edit</Button><Button size="sm" variant="text" className="text-red" onClick={() => setRemoving(a)}>Delete</Button></p>}</li>)}</ul>}
        </LoadedPages>
      </Panel>
      {removing && <Confirm title="Delete this draft?" action="Delete" danger busy={remove.isPending} onConfirm={() => remove.mutate(removing.id)} onClose={() => setRemoving(null)}>“{removing.headline}”</Confirm>}
    </div>
  );
}

/* ---------- Analytics ---------- */
const BARS = ['bg-deep', 'bg-ai', 'bg-primary', 'bg-star', 'bg-line', 'bg-line'];
export function AnalyticsPage() {
  const query = useGet<Analytics>('/admin/analytics');
  return (
    <Loaded query={query} loading={<div className="grid gap-4 md:grid-cols-3">{[1, 2, 3].map((n) => <Skeleton key={n} className="h-28" />)}<Skeleton className="h-80 md:col-span-2" /><Skeleton className="h-80" /></div>}>
      {(a) => {
        const cards: [string, string, string, boolean?][] = [
          ['Monthly Gross Merchandise Value', formatDzd(a.gmv), a.gmvChange === null ? 'Last 30 days' : `${a.gmvChange >= 0 ? '+' : ''}${a.gmvChange}% vs the 30 days before`, a.gmvChange !== null && a.gmvChange < 0],
          ['Average Multi-Business Order Size', a.splitSize === null ? 'None yet' : `${formatNumber(a.splitSize)} pcs`, a.splitBakeries === null ? 'No split orders yet' : `${a.splitBakeries} bakeries per split order`],
          ['Customer Repeat Order Rate', a.repeatRate === null ? 'None yet' : `${a.repeatRate}%`, 'Customers with two or more orders'],
        ];
        return (
          <>
            <ul className="mb-5 grid gap-4 md:grid-cols-3">{cards.map(([label, value, note, down]) => <li key={label} className="card p-5 shadow-card"><p className="text-xs font-semibold text-muted">{label}</p><p className="font-heading text-2xl font-semibold">{value}</p><p className={cn('text-2sm', down ? 'text-orange' : 'text-green')}>{note}</p></li>)}</ul>
            <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.42fr)_minmax(0,1fr)]">
              <section className="card p-5 shadow-card"><h2 className="mb-4 text-lg font-semibold">Order Volume by Wilaya</h2>
                <ul className="flex flex-col gap-4">{a.wilayas.map((w, i) => <li key={w.code} className="text-2sm"><span className="mb-1 flex justify-between text-primary"><span>{w.name} ({w.code})</span><span>{plural(w.orders, 'order')} ({w.share}%)</span></span><span aria-hidden className="block h-2.5 overflow-hidden rounded-full bg-[#dcdcdc]"><span className={cn('block h-full rounded-full', BARS[i])} style={{ width: `${w.share}%` }} /></span></li>)}</ul>{!a.wilayas.length && <p className="text-2sm text-muted">No orders yet</p>}</section>
              <section className="card p-5 shadow-card"><h2 className="mb-2 text-lg font-semibold">Category Share</h2><ul className="divide-y divide-line text-2sm">{a.categories.map((c) => <li key={c.name} className="flex justify-between py-2.5">{c.name}<b className="font-semibold">{c.share}%</b></li>)}</ul>{!a.categories.length && <p className="text-2sm text-muted">No orders yet</p>}</section>
            </div>
          </>
        );
      }}
    </Loaded>
  );
}

/* ---------- Audit history ---------- */
const TYPES = { business: 'Bakeries', customer: 'Customers', order: 'Orders', content: 'Content', dispute: 'Disputes', category: 'Categories', announcement: 'Announcements' };
const ACTIONS: Record<string, [string, Tone]> = {
  'business.verify_docs': ['Documents Verified', 'success'], 'business.approve': ['Approval', 'success'], 'business.reject': ['Rejection', 'danger'], 'business.suspend': ['Suspension', 'danger'], 'business.reinstate': ['Reinstatement', 'success'], 'business.level': ['Reputation Change', 'warning'],
  'customer.suspend': ['Suspension', 'danger'], 'customer.reinstate': ['Reinstatement', 'success'], 'customer.flag': ['Customer Flag', 'warning'], 'customer.reset_password': ['Password Reset', 'warning'], 'order.intervene': ['Order Intervention', 'warning'],
  'content.dismiss': ['Report Dismissed', 'success'], 'content.restrict': ['Content Restricted', 'danger'], 'content.remove': ['Content Moderation', 'danger'], 'dispute.decide': ['Dispute Decision', 'warning'], 'announcement.send': ['Announcement', 'tonal'],
  'category.create': ['Category Added', 'tonal'], 'category.update': ['Category Changed', 'tonal'], 'category.delete': ['Category Deleted', 'danger'],
};
export function AuditPage() {
  const { get, set } = useFilters();
  const admins = useGet<{ id: string; fullName: string }[]>('/admin/admins');
  const names = ['type', 'adminId', 'from', 'to'];
  const active = names.filter((name) => get(name));
  const list = usePages<AuditView>(`/admin/audit?${new URLSearchParams(active.map((name) => [name, get(name)]))}`);
  const change = (name: string) => (event: { target: { value: string } }) => set({ [name]: event.target.value });
  return (
    <>
      <section aria-label="Filters" className="card mb-5 flex flex-wrap items-end gap-3 p-4">
        <Select label="Action" placeholder="All Action Types" value={get('type')} options={TYPES} onChange={change('type')} /><Select label="Admin" placeholder="All Admins" value={get('adminId')} options={(admins.data ?? []).map((a) => [a.id, a.fullName])} onChange={change('adminId')} />
        <Input label="From" type="date" value={get('from')} max={get('to') || undefined} className="grey" onChange={change('from')} /><Input label="To" type="date" value={get('to')} min={get('from') || undefined} className="grey" onChange={change('to')} />
        {active.length > 0 && <Button size="sm" variant="text" onClick={() => set(Object.fromEntries(names.map((name) => [name, ''])))}>Clear</Button>}
      </section>
      <Panel>
        <LoadedPages query={list} loading={<div className="p-4"><LoadingRows className="h-12" /></div>} empty={<Empty icon="history" title="No entries found" />}>
          {(rows) => <Table label="Audit history" heads={['Action', 'Target Entity', 'Admin', 'Date & Time', 'Mandatory Reason']}>{rows.map((a) => { const [label, tone] = ACTIONS[a.action] ?? [a.action, 'tonal' as const]; return <tr key={a.id}><Td><Badge tone={tone}>{label}</Badge></Td><Td className="font-medium">{a.target}</Td><Td>{a.admin}</Td><Td><Mono className="whitespace-nowrap text-muted">{formatDateTime(a.createdAt)}</Mono></Td><Td className="text-muted">{a.reason}</Td></tr>; })}</Table>}
        </LoadedPages>
      </Panel>
    </>
  );
}

/* ---------- Search ---------- */
interface Hit { id: string; href: string; code: string; title: string; note: string; end?: ReactNode }
function Results<T>({ title, path, row }: { title: string; path: string; row: (item: T) => Hit }) {
  const query = useGet<Page<T>>(path);
  return (
    <Panel title={title} note={query.data && `${formatNumber(query.data.total)} found`}>
      <Loaded query={query} loading={<div className="p-4"><LoadingRows rows={2} className="h-12" /></div>}>
        {({ data }) => data.length ? <ul className="divide-y divide-line border-t border-line">{data.map(row).map((hit) => <li key={hit.id}><Link href={hit.href} className="flex items-center gap-3 px-5 py-3 text-2sm hover:bg-tonal-soft"><Mono className="w-20 shrink-0 text-muted">{hit.code}</Mono><span className="min-w-0 flex-1"><b className="block font-medium">{hit.title}</b><span className="text-xs text-muted">{hit.note}</span></span>{hit.end}<Icon name="chevron_right" className="text-muted" /></Link></li>)}</ul> : <p className="border-t border-line px-5 py-4 text-2sm text-muted">Nothing found</p>}
      </Loaded>
    </Panel>
  );
}
export function SearchPage() {
  const text = useFilters().get('q');
  if (!text) return <Empty icon="search" title="Type something to search" className="card">Use an order code, a bakery, a customer name or a phone number.</Empty>;
  const q = `q=${encodeURIComponent(text)}`;
  return (
    <div className="flex flex-col gap-5"><p className="text-sm text-muted">Results for “{text}”</p>
      <Results<OrderSummary> title="Orders" path={`/admin/orders?limit=8&${q}`} row={(o) => ({ id: o.id, href: `/orders?id=${o.id}`, code: o.code, title: `${formatNumber(o.quantity)} ${o.item}`, note: `${o.customer} • ${o.bakeries.join(', ') || 'No bakery'}`, end: <StageBadge stage={o.stage} /> })} />
      <Results<AdminBusiness> title="Bakeries" path={`/admin/businesses?limit=8&${q}`} row={(b) => ({ id: b.id, href: `/businesses?id=${b.id}`, code: b.code, title: b.name, note: `${b.owner} • ${b.wilaya}` })} />
      <Results<AdminCustomer> title="Customers" path={`/admin/customers?limit=8&${q}`} row={(c) => ({ id: c.id, href: `/customers?${new URLSearchParams({ q: c.code, id: c.id })}`, code: c.code, title: c.name, note: `${c.wilaya} • ${plural(c.orders, 'order')}` })} />
    </div>
  );
}

/* ---------- Account and sign-in ---------- */
export function AccountPage() {
  const me = useUser();
  const router = useRouter();
  const session = useSession();
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <section className="card p-5"><h2 className="mb-4 text-lg font-semibold">{me.fullName}</h2><dl className="mb-5 grid grid-cols-2 gap-4"><Info label="Email">{me.email}</Info><Info label="Role">{me.role === 'lead_admin' ? 'Lead Admin' : 'Admin'}</Info></dl><p className="mb-5 text-2sm text-muted">Every sign-in needs a code from your email. Everything you change is written to the audit history.</p><Button size="sm" variant="outline" icon="logout" onClick={() => void session.end().then(() => router.replace('/login'))}>Sign out</Button></section>
      <section className="card p-5"><h2 className="mb-4 text-lg font-semibold">Password</h2><PasswordForm /></section>
    </div>
  );
}
const Entrance = ({ title, note, children }: { title: string; note: string; children: ReactNode }) => (
  <main className="flex min-h-dvh flex-col items-center justify-center gap-8 bg-sidebar p-4"><Logo cream />
    <section className="card w-full max-w-sm p-6"><h1 className="text-xl font-semibold">{title}</h1><p className="mb-5 text-2sm text-muted">{note}</p>{children}</section>
  </main>
);
export function LoginPage() {
  const router = useRouter();
  return (
    <Entrance title="Admin Console" note="Only for the Delica team">
      <LoginForm area="admin" action="Continue" onDone={() => router.replace(safeNext(new URLSearchParams(location.search).get('next'), '/'))} />
    </Entrance>
  );
}
export function ForgotPage() {
  const router = useRouter();
  return (
    <Entrance title="Forgot your password?" note="We send a code to your work email">
      <ForgotForm area="admin" onDone={() => router.replace('/login')} />
      <Link href="/login" className="mt-4 inline-block py-1 text-xs font-semibold text-primary hover:underline">Back to sign in</Link>
    </Entrance>
  );
}
