import type { Metadata } from 'next';
import { MorePage } from '@/components/pages';

export const metadata: Metadata = { title: 'More' };
export default function Page() {
  return <MorePage />;
}
