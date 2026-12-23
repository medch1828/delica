import type { Metadata } from 'next';
import { MatchingPage } from '@/components/orders';

export const metadata: Metadata = { title: 'AI matching' };
export default function Page() {
  return <MatchingPage />;
}
