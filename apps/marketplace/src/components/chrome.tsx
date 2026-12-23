'use client';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import type { AccountSummary } from '@delica/shared';
import { Logo } from '@delica/ui/logo';
import { Avatar, ButtonLink, Icon, type IconName } from '@delica/ui';
import { useGet, useMe } from '@delica/ui/data';
import { cn } from '@delica/ui/utils';

function SearchPill() {
  const router = useRouter();
  const current = useSearchParams().get('q') ?? '';
  return (
    <form
      key={current} role="search" className="relative w-full max-w-md"
      onSubmit={(event) => {
        event.preventDefault();
        const q = String(new FormData(event.currentTarget).get('q') ?? '').trim();
        router.push(`/bakeries${q ? `?q=${encodeURIComponent(q)}` : ''}`);
      }}
    >
      <Icon name="search" className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink" />
      <input name="q" type="search" defaultValue={current} aria-label="Search bakeries and pastries" placeholder="Search baklawa, custom cakes, Algiers..." className="control min-h-10 rounded-full pl-11" />
    </form>
  );
}

export function Header() {
  const { data: me } = useMe();
  return (
    <header className="sticky top-0 z-30 border-b border-line/60 bg-page">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-4 px-4 md:px-8">
        <Logo />
        <div className="hidden flex-1 justify-center md:flex"><Suspense><SearchPill /></Suspense></div>
        <nav aria-label="Account" className="flex min-h-11 items-center gap-1 sm:gap-3">
          <Link href="/help" className="hidden rounded-lg px-3 py-2 text-sm font-semibold text-muted hover:text-primary sm:block">Help</Link>
          {me ? (
            <Link href="/account" className="flex items-center gap-3 rounded-full py-1 pr-1 pl-3 text-sm font-semibold hover:bg-tonal-soft">
              <span className="hidden sm:inline">{me.fullName}</span>
              <span className="relative"><Avatar name={me.fullName} src={me.business?.avatarUrl} className="size-9 bg-primary text-xs text-white" />{me.unread > 0 && <span aria-label={`${me.unread} unread notifications`} className="absolute -top-0.5 -right-0.5 size-3 rounded-full border-2 border-page bg-ai" />}</span>
            </Link>
          ) : me === null && (
            <>
              <Link href="/login" className="rounded-lg px-3 py-2 text-sm font-semibold text-primary hover:underline">Log in</Link>
              <ButtonLink href="/signup" className="min-h-10">Sign up</ButtonLink>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

export const Footer = () => (
  <footer className="border-t border-line/60 bg-surface">
    <div className="mx-auto flex max-w-[1280px] flex-col gap-4 px-4 py-8 text-sm md:flex-row md:items-center md:justify-between md:px-8 md:pr-40">
      <p className="flex flex-wrap items-center gap-x-6 gap-y-1"><span className="flex items-center gap-2.5 font-semibold"><span aria-hidden className="size-2.5 rotate-45 bg-star" />DELICA</span><span className="text-muted">Collaborative Pastry & Bakery Marketplace in Algeria</span></p>
      <nav aria-label="Footer" className="flex gap-6 text-xs font-semibold text-muted">
        <Link href="/about" className="py-2 hover:text-primary">About</Link><a href={`${process.env.KITCHEN_URL}/signup`} className="py-2 hover:text-primary">For Bakeries</a><Link href="/help" className="py-2 hover:text-primary">Help Center</Link>
      </nav>
    </div>
  </footer>
);

export const HelpPill = () => {
  const path = usePathname();
  return path === '/help' ? null : (
    <Link href="/help" className="fixed right-4 bottom-20 z-20 flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-white shadow-lg hover:bg-primary-hover md:right-6 md:bottom-6"><Icon name="support_agent" />Help</Link>
  );
};

const TABS: [href: string, label: string, icon: IconName, active: RegExp][] = [
  ['/', 'Home', 'home', /^\/$/], ['/bakeries', 'Bakeries', 'storefront', /^\/bakeries/], ['/order/new', 'Order', 'add_circle', /^\/order\//],
  ['/account/orders/active', 'My orders', 'receipt_long', /^\/(orders|account\/(orders|samples|tracking))/], ['/account', 'Account', 'person', /^\/(account$|account\/(?!orders|samples|tracking)|login|signup)/],
];
/** Phones get tabs at the bottom, like an app. */
export function MobileTabs() {
  const path = usePathname();
  const { data: me } = useMe();
  const { data: summary } = useGet<AccountSummary>(me?.role === 'customer' ? '/account/summary' : null);
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
      {TABS.map(([href, label, icon, active]) => {
        const on = active.test(path);
        return (
          <Link key={href} href={href} aria-current={on ? 'page' : undefined} className={cn('relative flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-semibold', on ? 'bg-tonal-soft text-primary' : 'text-muted')}>
            <Icon name={icon} className="size-6" />{label}
            {href === '/account/orders/active' && Boolean(summary?.samples) && <span className="absolute top-1.5 right-[calc(50%-1.25rem)] flex size-4 items-center justify-center rounded-full bg-ai text-[10px] text-white">{summary!.samples}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
