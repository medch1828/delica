import type { Metadata } from 'next';
import { OfflineScreen } from '@delica/ui/screens';

export const metadata: Metadata = { title: 'Offline' };
export default function Page() {
  return <OfflineScreen />;
}
