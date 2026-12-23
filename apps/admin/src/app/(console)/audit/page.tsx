import type { Metadata } from 'next';
import { AuditPage } from '@/components/reports';

export const metadata: Metadata = { title: 'Audit history' };
export default function Page() {
  return <AuditPage />;
}
