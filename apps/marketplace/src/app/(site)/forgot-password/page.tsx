import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AuthCard } from '@/components/auth-card';
import { Container } from '@/components/page';

export const metadata: Metadata = { title: 'Forgot password' };
export default function Page() {
  return <Container className="py-8 md:py-20"><Suspense><AuthCard mode="forgot" /></Suspense></Container>;
}
