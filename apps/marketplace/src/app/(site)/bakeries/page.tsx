import type { Metadata } from 'next';
import { Suspense } from 'react';
import type { CategoryView } from '@delica/shared';
import { Container } from '@/components/page';
import { SearchPage } from '@/components/search';
import { LoadingRows } from '@delica/ui';
import { serverGet } from '@/lib/server';

export const metadata: Metadata = { title: 'Pastry businesses in Algeria' };
export const dynamic = 'force-dynamic';

export default async function BakeriesPage() {
  const categories = (await serverGet<CategoryView[]>('/categories')) ?? [];
  return <Container className="py-8"><Suspense fallback={<LoadingRows />}><SearchPage categories={categories.map(({ slug, name }) => ({ slug, name }))} /></Suspense></Container>;
}
