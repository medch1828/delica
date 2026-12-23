'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { initials, type AdminCounts } from '@delica/shared';
import { Guard, useUser } from '@delica/ui/guard';
import { Logo } from '@delica/ui/logo';
import { Dialog, Icon, IconButton, type IconName } from '@delica/ui';
import { useGet } from '@delica/ui/data';
import { cn } from '@delica/ui/utils';
import { useFilters } from './ui';

type CountKey = 'pendingBusinesses' | 'matching' | 'reports' | 'disputes';
type Item = [href: string, label: string, icon: IconName, title: string, count?: CountKey];
const GROUPS: [string, Item[]][] = [
  ['Operations', [['/', 'Overview', 'grid_view', 'Marketplace Overview'], ['/businesses', 'Business Owners', 'storefront', 'Business Owner Management', 'pendingBusinesses'], ['/customers', 'Customers', 'group', 'Customer Management'], ['/categories', 'Pastry Categories', 'category', 'Pastry Categories & Specializations']]],
  ['Orders & AI', [['/orders', 'Orders', 'receipt_long', 'Order Management'], ['/matching', 'AI Matching', 'hub', 'AI Matching Monitoring', 'matching'], ['/reputation', 'Reputation', 'workspace_premium', 'Reputation & Performance']]],
  ['Trust & Governance', [['/moderation', 'Moderation', 'shield', 'Content Moderation', 'reports'], ['/disputes', 'Disputes', 'gavel', 'Disputes & Complaints', 'disputes'], ['/announcements', 'Announcements', 'campaign', 'Announcements'], ['/analytics', 'Analytics', 'analytics', 'Analytics & Reports'], ['/audit', 'Audit History', 'history', 'Audit History']]],
];
const ITEMS = GROUPS.flatMap(([, items]) => items);
const TITLES: Record<string, string> = { '/search': 'Search Results', '/account': 'My Account' };
const WAITING: Record<CountKey, string> = { pendingBusinesses: 'Bakery applications to check', matching: 'Orders that need more bakeries', reports: 'Reported reviews and photos', disputes: 'Open disputes' };
const useCounts = () => useGet<AdminCounts>('/admin/counts', { every: 30_000 }).data;

function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const path = usePathname();
  const counts = useCounts();
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    addEventListener('keydown', close);
    return () => removeEventListener('keydown', close);
  }, [open, onClose]);
  return (
    <>
      {open && <button type="button" aria-label="Close menu" onClick={onClose} className="fixed inset-0 z-30 bg-ink/50 lg:hidden" />}
      <aside className={cn('fixed inset-y-0 left-0 z-40 flex w-[253px] flex-col overflow-y-auto bg-sidebar text-white transition-transform lg:visible lg:translate-x-0', open ? 'translate-x-0' : 'invisible -translate-x-full')}>
        <div className="flex h-16 shrink-0 items-center border-b border-white/10 px-5"><Logo href="/" cream /></div>
        <nav aria-label="Admin" className="flex-1 px-3 py-5">
          {GROUPS.map(([group, items]) => (
            <div key={group} className="mb-5"><p className="mb-2 px-3 text-xs font-medium tracking-wide text-white/65 uppercase">{group}</p>
              <ul className="flex flex-col gap-1">{items.map(([href, label, icon, , key]) => {
                const on = href === '/' ? path === href : path.startsWith(href);
                const count = key && counts?.[key];
                return <li key={href}><Link href={href} aria-current={on ? 'page' : undefined} onClick={onClose} className={cn('flex min-h-10 items-center gap-3 rounded-field px-3 text-2sm font-medium', on ? 'bg-primary' : 'text-white/85 hover:bg-white/10')}><Icon name={icon} />{label}{Boolean(count) && <span aria-label={`${count} waiting`} className={cn('ml-auto min-w-6 rounded-full px-2 py-0.5 text-center text-xs font-semibold', key === 'matching' ? 'bg-ai text-white' : 'bg-white text-sidebar')}>{count}</span>}</Link></li>;
              })}</ul></div>
          ))}
        </nav>
        <p className="border-t border-white/10 px-5 py-4 text-2sm text-white/65">Algiers Ops Hub • 58 Wilayas</p>
      </aside>
    </>
  );
}
function SearchBox() {
  const router = useRouter();
  const q = useFilters().get('q');
  return (
    <form key={q} role="search" className="relative order-last w-full md:order-none md:max-w-[460px] md:flex-1" onSubmit={(event) => { event.preventDefault(); const text = String(new FormData(event.currentTarget).get('q')).trim(); if (text) router.push(`/search?q=${encodeURIComponent(text)}`); }}>
      <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" /><input name="q" type="search" defaultValue={q} aria-label="Search orders, bakeries, customers" placeholder="Search orders, bakeries, customers..." maxLength={100} className="control grey pl-10" />
    </form>
  );
}
function Inside({ children }: { children: ReactNode }) {
  const me = useUser();
  const path = usePathname();
  const counts = useCounts();
  const [menu, setMenu] = useState(false);
  const [bell, setBell] = useState(false);
  const title = TITLES[path] ?? ITEMS.findLast(([href]) => path.startsWith(href))?.[3] ?? 'Admin';
  const waiting = ITEMS.filter((item) => item[4] && counts?.[item[4]]);
  return (
    <>
      <Sidebar open={menu} onClose={() => setMenu(false)} />
      <div className="lg:pl-[253px]">
        <header className="sticky top-0 z-20 flex min-h-16 flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-page px-4 py-2.5 lg:px-6">
          <IconButton name="menu" label="Open menu" onClick={() => setMenu(true)} className="lg:hidden" />
          <h1 className="mr-auto text-lg font-semibold">{title}</h1>
          <SearchBox />
          <div className="ml-auto flex items-center gap-2">
            <span className="relative"><IconButton name="notifications" label={waiting.length ? 'Waiting for you, new items' : 'Waiting for you'} onClick={() => setBell(true)} />{waiting.length > 0 && <span className="absolute top-1.5 right-2 size-2.5 rounded-full bg-ai" />}</span>
            <Link href="/account" className="flex items-center gap-2.5 border-l border-line py-1 pl-4 hover:opacity-80"><span aria-hidden className="flex size-8 items-center justify-center rounded-full bg-primary text-xs font-bold text-white">{initials(me.fullName)}</span><span className="text-xs leading-4 max-sm:sr-only"><b className="block font-semibold">{me.fullName}</b><span className="text-muted">{me.role === 'lead_admin' ? 'Lead Admin' : 'Admin'}</span></span></Link>
          </div>
        </header>
        <main className="mx-auto max-w-[1400px] p-4 lg:p-6">{children}</main>
      </div>
      {bell && (
        <Dialog title="Waiting for you" onClose={() => setBell(false)}>
          {waiting.length ? <ul className="flex flex-col gap-2">{waiting.map(([href, , icon, , key]) => <li key={href}><Link href={href === '/businesses' ? `${href}?status=pending` : href} onClick={() => setBell(false)} className="flex items-center gap-3 rounded-control bg-tonal-soft p-3 text-sm font-medium hover:bg-tonal"><Icon name={icon} className="text-primary" /><span className="flex-1">{WAITING[key!]}</span><b>{counts![key!]}</b></Link></li>)}</ul> : <p className="text-sm text-muted">Nothing needs you right now.</p>}
        </Dialog>
      )}
    </>
  );
}
export const AdminShell = ({ children }: { children: ReactNode }) => <Guard roles={['admin', 'lead_admin']} login="/login">{() => <Inside>{children}</Inside>}</Guard>;
