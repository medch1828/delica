'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { plural, formatDate, type AccountSummary, type OrderSummary } from '@delica/shared';
import { Guard, useUser } from '@delica/ui/guard';
import { Code, StageBadge } from '@delica/ui/status';
import { Badge, ButtonLink, Empty, Icon, Loaded, LoadedPages, LoadingRows, Skeleton, type IconName } from '@delica/ui';
import { useGet, usePages, useSession } from '@delica/ui/data';
import { cn, firstName } from '@delica/ui/utils';
import { Container, PageTitle } from './page';

const FAST = 20_000;
export const useSummary = () => useGet<AccountSummary>('/account/summary', { every: FAST });

const MENU: [href: string, label: string, icon: IconName, count?: keyof AccountSummary][] = [
  ['/account', 'My Orders', 'receipt_long'], ['/account/orders/active', 'Active Orders', 'bakery_dining', 'active'], ['/account/samples', 'Pending Sample Approvals', 'photo_camera', 'samples'],
  ['/account/tracking', 'Order Tracking', 'local_shipping'], ['/account/orders/completed', 'Completed Orders', 'check_circle'], ['/account/orders/history', 'Order History', 'history'],
  ['/account/reviews', 'My Reviews', 'star'], ['/account/moments', 'My Customer Moments', 'photo_library'], ['/account/notifications', 'Notifications', 'notifications'], ['/account/disputes', 'Reported Problems', 'gavel'], ['/account/settings', 'Account Settings', 'settings'],
];
function Menu() {
  const path = usePathname();
  const router = useRouter();
  const session = useSession();
  const me = useUser();
  const { data } = useSummary();
  return (
    <nav aria-label="My account" className="card flex gap-1 no-scrollbar overflow-x-auto p-2 lg:flex-col lg:self-start lg:overflow-visible lg:p-3">
      {MENU.map(([href, label, icon, count]) => {
        const on = path === href || (href === '/account/disputes' && path.startsWith(href));
        const number = href === '/account/notifications' ? me.unread : count && data?.[count];
        return (
          <Link key={href} href={href} aria-current={on ? 'page' : undefined} className={cn('flex min-h-11 shrink-0 items-center gap-2.5 rounded-field px-3 text-sm font-semibold whitespace-nowrap lg:whitespace-normal', on ? 'bg-primary text-white' : 'hover:bg-tonal-soft')}>
            <Icon name={icon} className="size-[18px]" /><span className="flex-1">{label}</span>
            {Boolean(number) && <Badge tone={href === '/account/notifications' ? 'solid' : count === 'samples' ? 'warning' : 'tonal'} className="px-2 py-0.5">{number}</Badge>}
          </Link>
        );
      })}
      <button type="button" className="flex min-h-11 shrink-0 items-center gap-2.5 rounded-field px-3 text-sm font-semibold whitespace-nowrap text-muted hover:bg-tonal-soft" onClick={() => void session.end().then(() => router.replace('/'))}><Icon name="logout" className="size-[18px]" />Log out</button>
    </nav>
  );
}
export const AccountShell = ({ children }: { children: ReactNode }) => (
  <Container className="py-6 md:py-8">
    <Guard roles={['customer']} login="/login">{() => <div className="grid gap-6 lg:grid-cols-[280px_1fr] lg:gap-8"><Menu /><div className="min-w-0">{children}</div></div>}</Guard>
  </Container>
);

export function OrderRow({ order }: { order: OrderSummary }) {
  const link = `/orders/${order.id}`;
  const moving = order.stage === 'production' || order.stage === 'delivery';
  return (
    <li className="card flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="mb-1 flex flex-wrap items-center gap-2"><Code>{order.code}</Code>{order.samplesPending ? <Badge tone="warning">{order.samplesPending} Sample{order.samplesPending === 1 ? '' : 's'} Pending</Badge> : <StageBadge stage={order.stage} />}</p>
        <h3 className="font-bold"><Link href={link} className="hover:underline">{order.quantity} {order.item}</Link></h3>
        <p className="text-sm text-muted">{order.bakeries.length === 1 ? order.bakeries[0] : order.bakeries.length ? `${plural(order.bakeries.length, 'bakery', 'bakeries')} assigned` : 'Finding bakeries'} • {order.fulfilment === 'delivery' ? 'Delivery' : 'Pickup'} {formatDate(order.deadlineAt)}</p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        {order.samplesPending > 0 && <ButtonLink href={`${link}/samples`}>Review Samples</ButtonLink>}
        {order.reviewsDue > 0 && <ButtonLink href={`${link}/review`}>Write a Review</ButtonLink>}
        {moving ? <ButtonLink variant="outline" href={`${link}/tracking`}>Track Order</ButtonLink> : <ButtonLink variant="outline" href={link}>View Order</ButtonLink>}
      </div>
    </li>
  );
}
export function OrderList({ filter, empty }: { filter: string; empty: ReactNode }) {
  const orders = usePages<OrderSummary>(`/orders?filter=${filter}`, FAST);
  return <LoadedPages query={orders} loading={<LoadingRows />} empty={empty}>{(rows) => <ul className="flex flex-col gap-3">{rows.map((order) => <OrderRow key={order.id} order={order} />)}</ul>}</LoadedPages>;
}
const NewOrder = () => <ButtonLink href="/order/new" size="lg" icon="add">New Order Request</ButtonLink>;

export function Dashboard() {
  const me = useUser();
  const summary = useSummary();
  return (
    <>
      <PageTitle title={`Welcome back, ${firstName(me.fullName)}`} action={<NewOrder />}>Manage your custom pastry orders, sample approvals, and Customer Moments.</PageTitle>
      <Loaded query={summary} loading={<Skeleton className="h-24" />}>
        {(data) => (
          <dl className="grid grid-cols-3 gap-3 sm:gap-4">
            {([['Active Orders', data.active, '/account/orders/active', 'text-primary'], ['Samples Awaiting Review', data.samples, '/account/samples', 'text-ai'], ['Published Moments', data.moments, '/account/moments', '']] as const).map(([label, value, href, colour]) => (
              <div key={label} className="card relative flex flex-col justify-between p-4 hover:shadow-md sm:p-5"><dt className="text-xs font-medium text-muted"><Link href={href} className="after:absolute after:inset-0">{label}</Link></dt><dd className={cn('text-3xl font-bold', colour)}>{value}</dd></div>
            ))}
          </dl>
        )}
      </Loaded>
      {Boolean(summary.data?.reviewsDue) && <p className="mt-4 flex flex-wrap items-center gap-3 rounded-card bg-tonal px-5 py-3 text-sm"><Icon name="reviews" className="text-primary" /><span className="flex-1">How was it? {summary.data!.reviewsDue} delivered {summary.data!.reviewsDue === 1 ? 'order is' : 'orders are'} waiting for your review.</span><Link href="/account/orders/completed" className="py-2 font-semibold text-primary underline underline-offset-4">Write a review</Link></p>}
      <section className="card mt-6 p-4 sm:p-6"><h2 className="mb-4 text-xl font-bold">Active Orders</h2>
        <OrderList filter="active" empty={<Empty title="No active orders" action={<NewOrder />}>Describe a cake or a full event assortment, and we find the bakeries.</Empty>} />
      </section>
    </>
  );
}
