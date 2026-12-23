import type { Metadata } from 'next';
import { OrderPage } from '@/components/orders';

export const metadata: Metadata = { title: 'Order details' };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <OrderPage id={(await params).id} offer />;
}
