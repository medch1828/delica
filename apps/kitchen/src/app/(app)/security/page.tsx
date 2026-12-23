import type { Metadata } from 'next';
import { SecurityPage } from '@/components/pages';

export const metadata: Metadata = { title: 'Change PIN' };
export default function Page() {
  return <SecurityPage />;
}
