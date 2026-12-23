'use client';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import {
  plural, LEVELS, categorySchema, formatDate, formatDzd, formatNumber, formatPhone, initials, keysOf, timeAgo,
  type AdminBusiness, type AdminCounts, type AdminCustomer, type AdminOverview, type CategoryView, type Level, type LevelChangeView,
} from '@delica/shared';
import { useUser } from '@delica/ui/guard';
import { LevelBadge, StageBadge } from '@delica/ui/status';
import { Badge, Button, Confirm, Empty, Icon, IconButton, Input, Loaded, LoadedPages, LoadingRows, ReasonDialog, Select, WilayaSelect, type IconName, type Tone } from '@delica/ui';
import { api } from '@delica/ui/api';
import { useGet, usePages, useSend } from '@delica/ui/data';
import { useForm } from '@delica/ui/form';
import { toast } from '@delica/ui/toast';
import { cn } from '@delica/ui/utils';
import { Info, Mono, Panel, Split, Table, Tabs, Td, useAct, useFilters } from './ui';

const signed = (value: number) => `${value >= 0 ? '+' : ''}${value}%`;
const query = (path: string, values: Record<string, string>) => {
  const params = new URLSearchParams(Object.entries(values).filter(([, value]) => value));
  return params.size ? `${path}?${params}` : path;
};

/* ---------- Overview ---------- */
export function OverviewPage() {
  const overview = useGet<AdminOverview>('/admin/overview', { every: 30_000 });
  return (
    <Loaded query={overview} loading={<><div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><LoadingRows rows={1} className="h-32" /><LoadingRows rows={1} className="h-32" /><LoadingRows rows={1} className="h-32" /><LoadingRows rows={1} className="h-32" /></div><LoadingRows rows={1} className="h-96" /></>}>
      {(o) => {
        const cards: [label: string, value: number, note: string, icon: IconName, tile: string, color: string, href: string][] = [
          ['Total Customers', o.customers, o.customersChange === null ? 'No customers a month ago' : `${signed(o.customersChange)} vs last 30 days`, 'group', 'bg-tonal text-primary', 'text-green', '/customers'],
          ['Total Business Owners', o.owners, '1 owner account per bakery', 'person', 'bg-tonal text-primary', 'text-muted', '/businesses'],
          ['Active Pastry Businesses', o.activeBusinesses, `${o.acceptingShare}% accepting orders`, 'storefront', 'bg-success text-on-success', 'text-green', '/businesses?status=approved'],
          ['Pending Applications', o.pending, `${o.pendingDocs} awaiting register verification`, 'pending_actions', 'bg-warning text-on-warning', 'text-orange', '/businesses?status=pending'],
        ];
        return (
          <>
            <ul className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{cards.map(([label, value, note, icon, tile, color, href]) => <li key={label}><Link href={href} className="card block p-5 hover:shadow-md"><span className="flex items-start justify-between gap-2 text-xs font-semibold text-muted">{label}<span className={cn('flex size-9 shrink-0 items-center justify-center rounded-field', tile)}><Icon name={icon} /></span></span><b className="mt-1 block font-heading text-2xl font-semibold">{formatNumber(value)}</b><span className={cn('text-xs', color)}>{note}</span></Link></li>)}</ul>
            <Panel title="Recent Platform Activity" note="Latest orders, bakery applications, disputes and reports" end={<Link href="/audit" className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline">View Audit History<Icon name="arrow_forward" className="size-4" /></Link>}>
              <Table label="Recent platform activity" heads={['Event', 'Entity', 'Wilaya', 'Status', 'Time|']}>{o.activity.map((a) => <tr key={`${a.event}-${a.id}`}><Td className="font-medium">{a.event}</Td><Td>{a.entity}</Td><Td className="text-muted">{a.wilaya}</Td><Td><Badge tone={a.tone}>{a.status}</Badge></Td><Td right className="whitespace-nowrap text-muted">{timeAgo(a.at)}</Td></tr>)}</Table>
              {!o.activity.length && <Empty icon="history" title="Nothing has happened yet" />}
            </Panel>
          </>
        );
      }}
    </Loaded>
  );
}

/* ---------- Bakeries ---------- */
const STATUS: Record<AdminBusiness['status'], [string, Tone]> = { pending: ['Pending', 'warning'], approved: ['Approved', 'success'], rejected: ['Rejected', 'danger'], suspended: ['Suspended', 'danger'] };
const StatusPill = ({ business: b }: { business: AdminBusiness }) => <Badge tone={STATUS[b.status][1]}>{b.status === 'pending' && !b.onboarded ? 'Registering' : STATUS[b.status][0]}</Badge>;
type BusinessAction = 'verify_docs' | 'approve' | 'reject' | 'suspend' | 'reinstate';
const ASK: Record<BusinessAction, [title: string, action: string, done: string, danger?: boolean]> = {
  verify_docs: ['Verify register document', 'Mark as verified', 'Document verified.'], approve: ['Approve this bakery', 'Approve', 'Bakery approved. It can receive orders now.'],
  reject: ['Reject this application', 'Reject', 'Application rejected. The owner sees your reason.', true], suspend: ['Suspend this bakery', 'Suspend', 'Bakery suspended.', true], reinstate: ['Reinstate this bakery', 'Reinstate', 'Bakery is active again.'],
};
function BusinessDetail({ business: b }: { business: AdminBusiness }) {
  const act = useAct();
  const [asking, setAsking] = useState<BusinessAction | null>(null);
  const waiting = b.status === 'pending' || b.status === 'rejected';
  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-4"><div><h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold">{b.name}<StatusPill business={b} /></h2><p className="text-2sm text-muted">Single Owner: {b.owner} • <Mono>{b.code}</Mono></p></div><LevelBadge level={b.level} /></div>
      <dl className="grid grid-cols-2 gap-4 py-4"><Info label="Commercial Register" mono>{b.registrationNo ?? 'Not given'}</Info><Info label="Phone & Email">{formatPhone(b.phone ?? '')}{b.email && <><br />{b.email}</>}</Info><Info label="Production Capacity">{formatNumber(b.weeklyCapacity)} pcs / week ({formatNumber(b.available)} free)</Info><Info label="Delivery Areas">{b.delivery.join(', ') || 'Pickup only'}</Info></dl>
      <p className="mb-1.5 text-xs font-semibold text-muted">Specializations</p><div className="mb-4 flex flex-wrap gap-2">{b.specialties.length ? b.specialties.map((name) => <span key={name} className="rounded-field bg-tonal px-2.5 py-1 text-xs font-semibold">{name}</span>) : <span className="text-2sm text-muted">None chosen</span>}</div>
      <dl className="grid grid-cols-3 gap-3 rounded-field border border-line p-3 font-semibold"><Info label="Portfolio">{plural(b.portfolio, 'photo')}</Info><Info label="Reviews">{b.ratingCount ? `${b.ratingAvg.toFixed(1)} ★ (${b.ratingCount})` : 'None yet'}</Info><Info label="Activity">{timeAgo(b.updatedAt)}</Info></dl>
      <div className="mt-4 flex flex-wrap items-center gap-2 text-2sm">{b.documentUrl ? <a href={b.documentUrl} target="_blank" rel="noreferrer" className="flex min-h-9 items-center gap-1.5 font-semibold text-primary hover:underline"><Icon name="open_in_new" />Open register document</a> : <span className="text-muted">No register document yet</span>}{b.docsVerified && <Badge tone="success" icon="verified">Verified</Badge>}{b.status === 'approved' && <Link href={`${process.env.MARKETPLACE_URL}/bakeries/${b.slug}`} target="_blank" className="ml-auto flex min-h-9 items-center gap-1.5 font-semibold text-primary hover:underline">Public page</Link>}</div>
      <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-4">
        {!b.docsVerified && <Button size="sm" variant="tonal" disabled={!b.documentUrl} onClick={() => setAsking('verify_docs')}>Verify Docs</Button>}
        {waiting && <Button size="sm" variant="deep" disabled={!b.docsVerified || !b.onboarded} title={b.docsVerified ? undefined : 'Verify the document first'} onClick={() => setAsking('approve')}>Approve</Button>}
        {b.status === 'pending' && <Button size="sm" variant="danger" onClick={() => setAsking('reject')}>Reject</Button>}
        {b.status === 'approved' && <Button size="sm" onClick={() => setAsking('suspend')}>Suspend</Button>}
        {b.status === 'suspended' && <Button size="sm" onClick={() => setAsking('reinstate')}>Reinstate</Button>}
      </div>
      {asking && <ReasonDialog title={ASK[asking][0]} action={ASK[asking][1]} danger={ASK[asking][3]} onClose={() => setAsking(null)} onSubmit={(reason) => act(`/admin/businesses/${b.id}/action`, { action: asking, reason }, ASK[asking][2])}><p className="text-sm text-muted">{b.name} • {b.owner}. {asking === 'suspend' ? 'Offers without an answer go to other bakeries. Accepted orders stay until you move them.' : asking === 'reject' ? 'The owner reads your reason and can send the application again.' : ''}</p></ReasonDialog>}
    </section>
  );
}
export function BusinessesPage() {
  const { get, set } = useFilters();
  const counts = useGet<AdminCounts>('/admin/counts').data?.businesses;
  const list = usePages<AdminBusiness>(query('/admin/businesses', { status: get('status'), q: get('q') }));
  const id = get('id');
  const shown = list.rows?.find((b) => b.id === id) ?? (id ? undefined : list.rows?.[0]);
  const single = useGet<AdminBusiness>(id && list.rows && !shown ? `/admin/businesses/${id}` : null);
  const all = counts && Object.values(counts).reduce((sum, n) => sum + n, 0);
  return (
    <>
      <Tabs value={get('status')} onChange={(status) => set({ status, id: '' })} options={[['', 'All', all], ...keysOf(STATUS).map((key): [string, string, number] => [key, STATUS[key][0], counts?.[key] ?? 0])]} />
      <Split open={Boolean(id)} onBack={() => set({ id: '' })} detail={shown ? <BusinessDetail key={shown.id} business={shown} /> : id ? <Loaded query={single}>{(b) => <BusinessDetail business={b} />}</Loaded> : null} list={(
        <LoadedPages query={list} empty={<Empty icon="storefront" title="No bakeries here" className="card" />}>
          {(rows) => <Panel><Table label="Bakeries" heads={['Business & Owner', 'Wilaya', 'Capacity', 'Status', 'Action|']}>{rows.map((b) => <tr key={b.id} className={cn(b.id === shown?.id && 'bg-tonal-soft/60')}><Td><b className="block font-medium">{b.name}</b><span className="text-xs text-muted">Owner: {b.owner}</span></Td><Td className="text-muted">{b.wilaya}{b.area && ` (${b.area})`}</Td><Td>{formatNumber(b.weeklyCapacity)} pcs/week</Td><Td><StatusPill business={b} /></Td><Td right><button type="button" onClick={() => set({ id: b.id })} aria-label={`Inspect ${b.name}`} className="min-h-9 text-xs font-semibold text-primary hover:underline">{b.id === shown?.id ? 'Selected' : 'Inspect'}</button></Td></tr>)}</Table></Panel>}
        </LoadedPages>
      )} />
    </>
  );
}

/* ---------- Customers ---------- */
const CUSTOMER: Record<AdminCustomer['status'], [string, Tone]> = { active: ['Active', 'success'], flagged: ['Flagged', 'warning'], suspended: ['Suspended', 'danger'] };
type CustomerAction = 'suspend' | 'reinstate' | 'flag' | 'reset_password';
const ASK_CUSTOMER: Record<CustomerAction, [title: string, action: string, done: string, note: string, danger?: boolean]> = {
  suspend: ['Suspend this customer', 'Suspend', 'Customer suspended.', 'They are signed out and cannot order.', true], reinstate: ['Reinstate this customer', 'Reinstate', 'Customer is active again.', 'They can order again.'],
  flag: ['Flag this customer', 'Flag', 'Customer flagged.', 'Only admins see the flag. The customer can still order.'], reset_password: ['Reset password', 'Send code', 'Code sent. The customer is signed out everywhere.', 'We send them a code to choose a new password.'],
};
function CustomerDetail({ customer: c }: { customer: AdminCustomer }) {
  const act = useAct();
  const [asking, setAsking] = useState<CustomerAction | null>(null);
  return (
    <section className="card p-5">
      <div className="flex items-start gap-3 border-b border-line pb-4"><span aria-hidden className="flex size-11 items-center justify-center rounded-full bg-tonal font-heading font-semibold">{initials(c.name)}</span><div className="flex-1"><h2 className="text-lg font-semibold">{c.name}</h2><p className="text-2sm text-muted"><Mono>{c.code}</Mono> • Joined {formatDate(c.joinedAt)}</p></div><Badge tone={CUSTOMER[c.status][1]}>{CUSTOMER[c.status][0]}</Badge></div>
      <dl className="grid grid-cols-2 gap-4 py-4"><Info label="Phone & Email">{c.phone ? formatPhone(c.phone) : 'No phone'}<br />{c.email}</Info><Info label="Primary Address">{[c.address, c.wilaya].filter(Boolean).join(', ')}</Info><Info label="Completed Orders">{c.completed} / {c.orders}{c.orders > 0 && ` (${Math.round((c.completed / c.orders) * 100)}%)`}</Info><Info label="Disputes Opened">{c.disputes}{c.disputes > 0 && ` (${c.openDisputes ? `${c.openDisputes} open` : 'resolved'})`}</Info></dl>
      <p className="mb-2 text-xs font-semibold text-muted">Recent Orders</p>
      <ul className="flex flex-col gap-2">{c.recent.map((o) => <li key={o.id}><Link href={`/orders?id=${o.id}`} className="flex items-center justify-between gap-3 rounded-field border border-line px-3 py-2 hover:bg-tonal-soft"><span className="min-w-0"><Mono className="font-medium">#{o.code} • {o.item}</Mono><span className="block text-xs text-muted">{o.bakeries.length > 1 ? `Split between ${o.bakeries.length} bakeries` : o.bakeries[0] ?? 'No bakery'}</span></span><StageBadge stage={o.stage} /></Link></li>)}{!c.recent.length && <li className="text-2sm text-muted">No orders yet</li>}</ul>
      <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
        {c.status === 'suspended' ? <Button size="sm" onClick={() => setAsking('reinstate')}>Reinstate Customer</Button> : <><Button size="sm" variant="quiet" onClick={() => setAsking('reset_password')}>Reset Password</Button>{c.status === 'active' ? <Button size="sm" variant="quiet" onClick={() => setAsking('flag')}>Flag</Button> : <Button size="sm" variant="quiet" onClick={() => setAsking('reinstate')}>Remove Flag</Button>}<Button size="sm" onClick={() => setAsking('suspend')}>Suspend Customer</Button></>}
      </div>
      {asking && <ReasonDialog title={ASK_CUSTOMER[asking][0]} action={ASK_CUSTOMER[asking][1]} danger={ASK_CUSTOMER[asking][4]} onClose={() => setAsking(null)} onSubmit={(reason) => act<{ devCode?: string }>(`/admin/customers/${c.id}/action`, { action: asking, reason }, ASK_CUSTOMER[asking][2]).then(({ devCode }) => { if (devCode) toast(`Development only, the code is ${devCode}`); })}><p className="text-sm text-muted">{c.name}. {ASK_CUSTOMER[asking][3]}</p></ReasonDialog>}
    </section>
  );
}
export function CustomersPage() {
  const { get, set } = useFilters();
  const list = usePages<AdminCustomer>(query('/admin/customers', { wilaya: get('wilaya'), status: get('status'), q: get('q') }));
  const id = get('id');
  const shown = list.rows?.find((c) => c.id === id) ?? list.rows?.[0];
  return (
    <Split open={Boolean(id)} onBack={() => set({ id: '' })} detail={shown && <CustomerDetail key={shown.id} customer={shown} />} list={(
      <Panel>
        <div className="flex flex-wrap items-center gap-2 p-4"><WilayaSelect hideLabel placeholder="All Wilayas" value={get('wilaya')} onChange={(event) => set({ wilaya: event.target.value, id: '' })} /><Select label="Status" hideLabel placeholder="All Statuses" value={get('status')} options={keysOf(CUSTOMER).map((key) => [key, CUSTOMER[key][0]])} onChange={(event) => set({ status: event.target.value, id: '' })} /><span className="ml-auto text-xs font-medium text-muted">{list.rows ? `Showing ${list.rows.length} of ${formatNumber(list.total)}` : ''}</span></div>
        <LoadedPages query={list} loading={<div className="p-4"><LoadingRows className="h-14" /></div>} empty={<Empty icon="group" title="No customers found" action={<Button size="sm" variant="outline" onClick={() => set({ wilaya: '', status: '', q: '' })}>Clear filters</Button>} />}>
          {(rows) => <Table label="Customers" heads={['Customer', 'Wilaya', 'Orders|', 'Total Spend|', 'Status', 'Action|']}>{rows.map((c) => <tr key={c.id} className={cn(c.id === shown?.id && 'bg-tonal-soft/60')}><Td><b className="block font-medium">{c.name}</b><Mono className="text-muted">{c.code}</Mono></Td><Td className="text-muted">{c.wilaya}</Td><Td right>{c.orders}</Td><Td right className="whitespace-nowrap">{formatDzd(c.spend)}</Td><Td><Badge tone={CUSTOMER[c.status][1]}>{CUSTOMER[c.status][0]}</Badge></Td><Td right><button type="button" onClick={() => set({ id: c.id })} aria-label={`Inspect ${c.name}`} className="min-h-9 text-xs font-semibold text-primary hover:underline">{c.id === shown?.id ? 'Selected' : 'Inspect'}</button></Td></tr>)}</Table>}
        </LoadedPages>
      </Panel>
    )} />
  );
}

/* ---------- Pastry categories ---------- */
const TREE = '/admin/categories';
type Saved = CategoryView[];
function CategoryForm({ category, parentId, tree, locked, onDone }: { category: CategoryView | null; parentId: string; tree: Saved; locked: boolean; onDone: () => void }) {
  const client = useQueryClient();
  const form = useForm(categorySchema, { name: category?.name ?? '', parentId: category ? category.parentId ?? '' : parentId, sortOrder: String(category?.sortOrder ?? 1), minBatch: String(category?.minBatch ?? 50), keywords: category?.keywords.join(', ') ?? '' });
  const [removing, setRemoving] = useState(false);
  const store = (fresh: Saved) => client.setQueryData([TREE], fresh);
  const options = { refreshes: ['/categories', '/home'], onError: form.fail };
  const save = useSend((body: object) => api<Saved>(category ? `${TREE}/${category.id}` : TREE, { method: category ? 'PATCH' : 'POST', body }), { ...options, done: 'Category saved.', onSuccess: (fresh) => { store(fresh); if (!category) onDone(); } });
  const remove = useSend(() => api<Saved>(`${TREE}/${category!.id}`, { method: 'DELETE' }), { ...options, done: 'Category deleted.', onSuccess: (fresh) => { store(fresh); onDone(); }, onError: () => setRemoving(false) });
  const parent = tree.find((c) => c.id === category?.parentId);
  return (
    <section className="card p-5">
      <div className="mb-4 border-b border-line pb-3"><h2 className="text-lg font-semibold">{category ? `Edit Specialization: ${category.name}` : 'New Specialization'}</h2><p className="text-2sm text-muted">{category ? (parent ? `Parent: ${parent.name}` : 'Main category') : 'Bakeries can choose it as soon as you save.'}</p></div>
      <form noValidate className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); const body = form.check({ parentId: form.values.parentId || null, keywords: form.values.keywords.split(',').map((word) => word.trim()).filter(Boolean), active: category?.active ?? true }); if (body) save.mutate(body); }}>
        <Input {...form.field('name')} label="Display Name" className="grey" />
        {!category && <Select {...form.field('parentId')} label="Belongs to" placeholder="Nothing (main category)" options={tree.map((c) => [c.id, c.name])} />}
        <div className="grid grid-cols-2 gap-3"><Input {...form.field('sortOrder')} label="Sort Order" type="number" min={0} className="grey" /><Input {...form.field('minBatch')} label="AI Split Min Batch" type="number" min={1} className="grey" /></div>
        <Input {...form.field('keywords')} label="AI Detection Keywords" hint="Words separated by commas" className="grey" />
        {locked && <p className="flex gap-2 text-2sm text-muted"><Icon name="lock" className="size-4" />Only a lead admin can change categories.</p>}
        <div className="flex flex-wrap gap-2 border-t border-line pt-4">
          {category ? <Button size="sm" variant={category.active ? 'danger' : 'quiet'} disabled={locked} onClick={() => save.mutate({ active: !category.active })}>{category.active ? 'Deactivate' : 'Activate'}</Button> : <Button size="sm" variant="quiet" onClick={onDone}>Cancel</Button>}
          {category && !category.businesses && !category.children.length && <Button size="sm" variant="text" disabled={locked} onClick={() => setRemoving(true)}>Delete</Button>}
          <Button size="sm" type="submit" className="ml-auto" disabled={locked} busy={save.isPending}>{category ? 'Save Changes' : 'Add Category'}</Button>
        </div>
      </form>
      {removing && <Confirm title={`Delete “${category!.name}”?`} action="Delete" danger busy={remove.isPending} onConfirm={() => remove.mutate(undefined)} onClose={() => setRemoving(false)}>You cannot undo this. To hide it for now, choose Deactivate instead.</Confirm>}
    </section>
  );
}
function CategoryTree({ tree }: { tree: Saved }) {
  const { get, set } = useFilters();
  const client = useQueryClient();
  const locked = useUser().role !== 'lead_admin';
  const [dragged, setDragged] = useState<string | null>(null);
  const id = get('id');
  const selected = tree.flatMap((c) => [c, ...c.children]).find((c) => c.id === id) ?? tree[0]?.children[0] ?? tree[0] ?? null;
  /** Dropping a group somewhere else renumbers the groups. The Sort Order field does the same without a mouse. */
  const move = useSend(async (order: Saved) => {
    let fresh = tree;
    for (const [i, group] of order.entries()) if (group.sortOrder !== i + 1) fresh = await api<Saved>(`${TREE}/${group.id}`, { method: 'PATCH', body: { sortOrder: i + 1 } });
    return fresh;
  }, { done: 'New order saved.', refreshes: ['/categories', '/home', TREE], onSuccess: (fresh) => client.setQueryData([TREE], fresh), optimistic: { path: TREE, update: (_: Saved, order) => order } });
  const drop = (target: string) => {
    if (!dragged || dragged === target) return;
    const order = tree.filter((c) => c.id !== dragged);
    order.splice(tree.findIndex((c) => c.id === target), 0, tree.find((c) => c.id === dragged)!);
    move.mutate(order);
  };
  return (
    <Split open={Boolean(id)} onBack={() => set({ id: '' })} detail={<CategoryForm key={id === 'new' ? 'new' : selected?.id} category={id === 'new' ? null : selected} parentId={selected?.parentId ?? selected?.id ?? ''} tree={tree} locked={locked} onDone={() => set({ id: '' })} />} list={(
      <Panel title="Taxonomy Tree" note="Used by AI Matching to validate business specializations" end={<Button size="sm" icon="add" disabled={locked} onClick={() => set({ id: 'new' })}>Add Sub-category</Button>}>
        <ul className="flex flex-col gap-3 border-t border-line p-4">
          {tree.map((group, i) => (
            <li key={group.id} onDragOver={(event) => { if (dragged) event.preventDefault(); }} onDrop={() => drop(group.id)} className={cn('overflow-hidden rounded-field border border-line', dragged === group.id && 'opacity-50')}>
              <div className="flex items-center gap-2 bg-tonal py-1 pr-2 pl-3 text-sm font-semibold">{!locked && <span draggable title="Drag to reorder" onDragStart={() => setDragged(group.id)} onDragEnd={() => setDragged(null)} className="cursor-grab text-muted"><Icon name="drag_indicator" /></span>}{i + 1}. {group.name}<Badge tone={group.active ? 'success' : 'warning'}>{group.active ? 'Active' : 'Hidden'}</Badge><span className="ml-auto text-2sm font-normal text-muted">{plural(group.businesses, 'bakery', 'bakeries')}</span><IconButton name="edit" label={`Edit ${group.name}`} className="size-9" onClick={() => set({ id: group.id })} /></div>
              <ul className="divide-y divide-line">{group.children.map((child) => <li key={child.id} className={cn('flex items-center gap-2 py-0.5 pr-2 pl-11 text-2sm', child.id === selected?.id && id !== 'new' && 'bg-tonal-soft/60')}>{child.name}{!child.active && <Badge tone="warning">Hidden</Badge>}<span className="ml-auto text-muted">{plural(child.businesses, 'bakery', 'bakeries')}</span><IconButton name="edit" label={`Edit ${child.name}`} className="size-9" onClick={() => set({ id: child.id })} /></li>)}</ul>
            </li>
          ))}
        </ul>
      </Panel>
    )} />
  );
}
export const CategoriesPage = () => <Loaded query={useGet<Saved>(TREE)}>{(tree) => <CategoryTree tree={tree} />}</Loaded>;

/* ---------- Reputation ---------- */
function LevelDialog({ business: b, onClose }: { business: AdminBusiness; onClose: () => void }) {
  const act = useAct();
  const options = keysOf(LEVELS).filter((level) => level !== b.level);
  const [level, setLevel] = useState<string>(options[0]!);
  return <ReasonDialog title={`Change the level of ${b.name}`} action="Change Level" onClose={onClose} onSubmit={(reason) => act(`/admin/businesses/${b.id}/level`, { level, reason }, 'Level changed. The owner was told.')}><p className="text-sm text-muted">Now {LEVELS[b.level]}, {b.score} / 100.</p><Select label="New level" value={level} options={options.map((key) => [key, LEVELS[key]])} onChange={(event) => setLevel(event.target.value)} /></ReasonDialog>;
}
export function ReputationPage() {
  const { get, set } = useFilters();
  const list = usePages<AdminBusiness>(query('/admin/reputation', { level: get('level') }));
  const changes = usePages<LevelChangeView>('/admin/level-changes');
  const [changing, setChanging] = useState<AdminBusiness | null>(null);
  const percent = (b: AdminBusiness, value: number) => (b.completedOrders ? `${value.toFixed(1)}%` : '–');
  const rank: Record<Level, number> = { emerging: 0, trusted: 1, premium: 2 };
  return (
    <div className="flex flex-col gap-5">
      <Panel title="Business Performance Rankings" end={<Select label="Level" hideLabel placeholder="All Tiers" value={get('level')} options={LEVELS} onChange={(event) => set({ level: event.target.value })} />}>
        <LoadedPages query={list} loading={<div className="p-4"><LoadingRows className="h-12" /></div>} empty={<Empty icon="workspace_premium" title="No bakeries at this level" />}>
          {(rows) => <Table label="Business performance rankings" heads={['Business', 'Level', 'Score|', 'Rating|', 'Completion|', 'Punctuality|', 'Reliability|', 'Action|']}>{rows.map((b) => <tr key={b.id}><Td className="font-medium"><Link href={`/businesses?id=${b.id}`} className="hover:underline">{b.name} ({b.wilaya})</Link></Td><Td><LevelBadge level={b.level} /></Td><Td right className="font-semibold whitespace-nowrap">{b.score} / 100</Td><Td right className="whitespace-nowrap">{b.ratingCount ? `${b.ratingAvg.toFixed(1)} ★` : '–'}</Td><Td right>{percent(b, b.completionRate)}</Td><Td right>{percent(b, b.punctualityRate)}</Td><Td right>{percent(b, b.reliabilityRate)}</Td><Td right><button type="button" onClick={() => setChanging(b)} aria-label={`Change level of ${b.name}`} className="min-h-9 text-xs font-semibold whitespace-nowrap text-primary hover:underline">Change Level</button></Td></tr>)}</Table>}
        </LoadedPages>
      </Panel>
      <Panel title="Level Change History" note="All manual tier overrides recorded with date, admin, and mandatory reason">
        <LoadedPages query={changes} loading={<div className="p-4"><LoadingRows className="h-12" /></div>} empty={<Empty icon="history" title="No level was changed yet" />}>
          {(rows) => <Table label="Level change history" heads={['Business', 'Transition', 'Admin', 'Date', 'Recorded Reason']}>{rows.map((c) => <tr key={c.id}><Td className="font-medium">{c.business}</Td><Td className="whitespace-nowrap">{LEVELS[c.from]} → <b className={cn('font-semibold', rank[c.to] < rank[c.from] ? 'text-red' : 'text-green')}>{LEVELS[c.to]}</b></Td><Td>{c.admin}</Td><Td><Mono className="whitespace-nowrap text-muted">{c.createdAt.slice(0, 10)}</Mono></Td><Td className="text-muted">{c.reason}</Td></tr>)}</Table>}
        </LoadedPages>
      </Panel>
      {changing && <LevelDialog business={changing} onClose={() => setChanging(null)} />}
    </div>
  );
}
