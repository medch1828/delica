import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import type { BusinessProfile } from '@delica/shared';
import { Profile } from '@/components/profile';
import { serverGet } from '@/lib/server';

export const dynamic = 'force-dynamic';
const load = cache((slug: string) => serverGet<BusinessProfile>(`/businesses/${encodeURIComponent(slug)}`));
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const business = await load((await params).slug);
  return business ? { title: `${business.name}, ${business.wilaya}`, description: business.about.slice(0, 160), openGraph: { images: business.coverUrl ? [business.coverUrl] : [] } } : { title: 'Bakery not found' };
}
export default async function BakeryPage({ params }: Props) {
  const business = await load((await params).slug);
  if (!business) notFound();
  return <Profile business={business} />;
}
