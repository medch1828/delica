import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AuthCard } from '@/components/auth-card';
import { Container } from '@/components/page';

export const metadata: Metadata = { title: 'Log in' };
export default function Page() {
  return <Container className="py-8 md:py-20"><Suspense><AuthCard mode="login" /></Suspense></Container>;
}
