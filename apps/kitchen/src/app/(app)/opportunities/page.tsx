import type { Metadata } from 'next';
import { OpportunitiesPage } from '@/components/orders';

export const metadata: Metadata = { title: 'Opportunities' };
export default function Page() {
  return <OpportunitiesPage />;
}
