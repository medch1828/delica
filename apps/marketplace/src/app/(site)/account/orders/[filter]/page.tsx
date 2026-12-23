import { notFound } from 'next/navigation';
import { OrderList } from '@/components/account';
import { PageTitle } from '@/components/page';
import { ButtonLink, Empty } from '@delica/ui';

const LISTS: Record<string, [title: string, text: string, empty: string]> = {
  active: ['Active Orders', 'Everything that is not delivered yet.', 'No active orders'],
  completed: ['Completed Orders', 'Delivered orders. Tell other customers how it was.', 'No completed orders yet'],
  history: ['Order History', 'All delivered and cancelled orders.', 'No past orders yet'],
};
export default async function Page({ params }: { params: Promise<{ filter: string }> }) {
  const { filter } = await params;
  const list = Object.hasOwn(LISTS, filter) ? LISTS[filter] : undefined;
  if (!list) notFound();
  return (
    <>
      <PageTitle title={list[0]}>{list[1]}</PageTitle>
      <OrderList filter={filter} empty={<Empty title={list[2]} className="card" action={<ButtonLink href="/order/new">New Order Request</ButtonLink>} />} />
    </>
  );
}
