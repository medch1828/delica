'use client';
import Link from 'next/link';
import type { ReviewView } from '@delica/shared';
import { Badge, ButtonLink, Empty, LoadedPages, LoadingRows } from '@delica/ui';
import { usePages } from '@delica/ui/data';
import { PageTitle } from './page';
import { Moment } from './profile';

export function MyReviews({ photos }: { photos?: boolean }) {
  const reviews = usePages<ReviewView>(`/me/reviews${photos ? '?photos=true' : ''}`);
  return (
    <>
      <PageTitle title={photos ? 'My Customer Moments' : 'My Reviews'}>{photos ? 'Reviews you shared with photos of the celebration.' : 'Everything you wrote about your delivered orders.'}</PageTitle>
      <LoadedPages query={reviews} loading={<LoadingRows className="h-48" />} empty={<Empty icon={photos ? 'photo_library' : 'reviews'} title={photos ? 'No moments yet' : 'No reviews yet'} className="card" action={<ButtonLink href="/account/orders/completed">Completed orders</ButtonLink>}>After a delivery you can share your experience and your photos.</Empty>}>
        {(rows) => <div className="grid gap-5 xl:grid-cols-2">{rows.map((review) => (
          <div key={review.id} className="flex flex-col gap-2"><p className="flex flex-wrap items-center gap-2 text-sm"><Link href={`/bakeries/${review.business.slug}`} className="font-bold text-primary hover:underline">{review.business.name}</Link>{review.visibility !== 'public' && <Badge tone="danger">{review.visibility === 'removed' ? 'Removed by our team' : 'Hidden by our team'}</Badge>}</p><Moment review={review} /></div>
        ))}</div>}
      </LoadedPages>
    </>
  );
}
