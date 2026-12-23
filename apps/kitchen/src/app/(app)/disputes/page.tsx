import type { Metadata } from 'next';
import { DisputesPage } from '@/components/pages';

export const metadata: Metadata = { title: 'Reported problems' };
export default function Page() {
  return <DisputesPage />;
}
