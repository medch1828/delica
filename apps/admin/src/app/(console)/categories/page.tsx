import type { Metadata } from 'next';
import { CategoriesPage } from '@/components/people';

export const metadata: Metadata = { title: 'Pastry categories' };
export default function Page() {
  return <CategoriesPage />;
}
