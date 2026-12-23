import type { Metadata } from 'next';
import { ProfilePage } from '@/components/kitchen';

export const metadata: Metadata = { title: 'Business profile' };
export default function Page() {
  return <ProfilePage />;
}
