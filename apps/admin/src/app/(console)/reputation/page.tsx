import type { Metadata } from 'next';
import { ReputationPage } from '@/components/people';

export const metadata: Metadata = { title: 'Reputation' };
export default function Page() {
  return <ReputationPage />;
}
