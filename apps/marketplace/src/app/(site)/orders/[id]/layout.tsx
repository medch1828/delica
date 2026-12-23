import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { OrderShell } from '@/components/order';

export const metadata: Metadata = { title: 'My order' };
export default async function OrderLayout({ children, params }: { children: ReactNode; params: Promise<{ id: string }> }) {
  return <OrderShell id={(await params).id}>{children}</OrderShell>;
}
