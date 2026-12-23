import type { Metadata } from 'next';
import { AuthPage } from '@/components/pages';

export const metadata: Metadata = { title: 'New PIN' };
export default function Page() {
  return <AuthPage mode="forgot" />;
}
