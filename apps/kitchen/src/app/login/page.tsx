import type { Metadata } from 'next';
import { AuthPage } from '@/components/pages';

export const metadata: Metadata = { title: 'Sign in' };
export default function Page() {
  return <AuthPage mode="login" />;
}
