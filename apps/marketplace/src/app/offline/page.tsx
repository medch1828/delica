import type { Metadata } from 'next';
import { OfflineScreen } from '@delica/ui/screens';

export const metadata: Metadata = { title: 'Offline' };
export default function Page() {
  return <OfflineScreen note="Check your connection. Your order draft is saved on this device." />;
}
