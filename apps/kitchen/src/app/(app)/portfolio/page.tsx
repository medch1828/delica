import type { Metadata } from 'next';
import { PortfolioPage } from '@/components/kitchen';

export const metadata: Metadata = { title: 'Portfolio' };
export default function Page() {
  return <PortfolioPage />;
}
