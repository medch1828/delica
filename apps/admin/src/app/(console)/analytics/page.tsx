import type { Metadata } from 'next';
import { AnalyticsPage } from '@/components/reports';

export const metadata: Metadata = { title: 'Analytics' };
export default function Page() {
  return <AnalyticsPage />;
}
