import type { Metadata } from 'next';
import { EarningsPage } from '@/components/pages';

export const metadata: Metadata = { title: 'Earnings' };
export default function Page() {
  return <EarningsPage />;
}
