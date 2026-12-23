import type { Metadata } from 'next';
import { SearchPage } from '@/components/reports';

export const metadata: Metadata = { title: 'Search' };
export default function Page() {
  return <SearchPage />;
}
