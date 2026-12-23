import type { Metadata } from 'next';
import { OrderForm } from '@/components/order-form';
import { Container } from '@/components/page';
import { serverGet } from '@/lib/server';
import type { BusinessProfile, CategoryView } from '@delica/shared';

export const metadata: Metadata = { title: 'Request a custom pastry order' };
export const dynamic = 'force-dynamic';

export default async function NewOrderPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { bakery, item, quantity } = await searchParams;
  const [categories, business] = await Promise.all([
    serverGet<CategoryView[]>('/categories'),
    typeof bakery === 'string' ? serverGet<BusinessProfile>(`/businesses/${encodeURIComponent(bakery)}`) : null,
  ]);
  return (
    <Container className="py-8">
      <OrderForm
        categories={(categories ?? []).flatMap((c) => (c.children.length ? c.children.map((child) => ({ id: child.id, name: `${c.name}: ${child.name}` })) : [{ id: c.id, name: c.name }]))}
        bakery={business && { id: business.id, name: business.name }}
        start={{ ...(typeof item === 'string' && { item }), ...(typeof quantity === 'string' && { quantity }) }}
      />
    </Container>
  );
}
