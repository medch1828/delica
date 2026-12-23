import { ReviewPage } from '@/components/order';

export default async function Page({ searchParams }: { searchParams: Promise<{ bakery?: string }> }) {
  return <ReviewPage bakery={(await searchParams).bakery} />;
}
