import type { Metadata } from 'next';
import { BusinessesPage } from '@/components/people';

export const metadata: Metadata = { title: 'Business owners' };
export default function Page() {
  return <BusinessesPage />;
}
