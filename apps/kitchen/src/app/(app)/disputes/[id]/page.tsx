import type { Metadata } from 'next';
import { DisputePage } from '@/components/pages';

export const metadata: Metadata = { title: 'Reported problem' };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <DisputePage id={(await params).id} />;
}
