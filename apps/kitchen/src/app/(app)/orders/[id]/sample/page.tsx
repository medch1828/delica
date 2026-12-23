import type { Metadata } from 'next';
import { SamplePage } from '@/components/orders';

export const metadata: Metadata = { title: 'Send a sample' };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <SamplePage id={(await params).id} />;
}
