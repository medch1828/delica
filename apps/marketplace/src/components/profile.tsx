'use client';
import { useState } from 'react';
import { REPORT_REASONS, formatMonth, formatNumber, priceText, type BusinessProfile, type ReviewView } from '@delica/shared';
import { AvailabilityDot, LevelBadge } from '@delica/ui/status';
import { Avatar, Badge, Button, ButtonLink, Dialog, Empty, Fact, Icon, IconButton, Photo, Rating, Select, Stars, Textarea } from '@delica/ui';
import { post, useMe, useSend } from '@delica/ui/data';
import { toast } from '@delica/ui/toast';
import { cn } from '@delica/ui/utils';
import { Container } from './page';

type Target = { target: 'review' | 'portfolio_photo'; targetId: string };
const TABS = { products: 'Products & Services', portfolio: 'Business Portfolio (Owner)', moments: 'Customer Moments (Verified)' };

export function ReportDialog({ target, onClose }: { target: Target; onClose: () => void }) {
  const [reason, setReason] = useState<string>(REPORT_REASONS[0]);
  const [details, setDetails] = useState('');
  const send = useSend(() => post('/reports', { ...target, reason, details }), { done: 'Thank you. Our team will look at it.', onSuccess: onClose });
  return (
    <Dialog title="Report this content" onClose={onClose}>
      <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); send.mutate(undefined); }}>
        <Select label="What is wrong?" options={REPORT_REASONS.map((r) => [r, r])} value={reason} onChange={(event) => setReason(event.target.value)} />
        <Textarea label="Details (optional)" value={details} maxLength={500} onChange={(event) => setDetails(event.target.value)} />
        <Button type="submit" busy={send.isPending}>Send report</Button>
      </form>
    </Dialog>
  );
}

export function Moment({ review, onReport }: { review: ReviewView; onReport?: () => void }) {
  return (
    <article className="card flex flex-col gap-3 p-5">
      <div className="flex items-start justify-between gap-3">
        <div><h3 className="font-bold">{review.customer}</h3><p className="text-sm text-muted">{[formatMonth(review.createdAt), review.occasion].filter(Boolean).join(' • ')}</p></div>
        <div className="flex items-center gap-1"><Badge tone="warning" icon="verified_fill" className="border border-line/40">Verified Purchase</Badge>{onReport && <IconButton name="flag" label="Report this review" onClick={onReport} className="size-9 text-muted" />}</div>
      </div>
      <Stars value={review.rating} />
      <p className="text-sm">“{review.body}”</p>
      {review.photos.length > 0 && <div className={cn('grid gap-2', review.photos.length > 1 && 'grid-cols-2')}>{review.photos.map((photo) => <Photo key={photo} src={photo} alt={`Photo shared by ${review.customer}`} className={cn('w-full rounded-field', review.photos.length > 1 ? 'h-32' : 'h-44')} />)}</div>}
      {review.reply && <p className="rounded-field bg-tonal-soft p-3 text-sm"><b className="block text-xs">Reply from {review.business.name}</b>{review.reply}</p>}
    </article>
  );
}

export function Profile({ business }: { business: BusinessProfile }) {
  const [tab, setTab] = useState<keyof typeof TABS>('products');
  const [report, setReport] = useState<Target | null>(null);
  const { data: me } = useMe();
  const startReport = (target: Target) => (me ? setReport(target) : toast('Log in to report content.', 'danger'));
  const goTo = (key: keyof typeof TABS) => { setTab(key); document.getElementById(key)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  const orderLink = `/order/new?bakery=${business.slug}`;
  const paused = business.availability === 'paused';

  return (
    <Container className="flex flex-col gap-8 py-8">
      <section className="card overflow-hidden">
        <Photo src={business.coverUrl} alt={`Inside ${business.name}`} eager className="h-44 w-full md:h-72" />
        <div className="flex flex-col gap-5 p-5 md:flex-row md:items-end md:p-8 md:pt-5">
          <Avatar src={business.avatarUrl} name={business.name} className="size-24 border-4 border-page shadow-md md:self-start" />
          <div className="flex-1">
            <h1 className="flex flex-wrap items-center gap-3 text-3xl font-bold">{business.name}<Badge>Pastry & Bakery</Badge><LevelBadge level={business.level} icon /></h1>
            <p className="mt-2 max-w-2xl text-base text-muted">{business.about}</p>
            <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2"><Rating value={business.ratingAvg} count={business.ratingCount} />
              <span className="flex items-center gap-1.5 text-sm text-muted"><Icon name="location_on" className="size-[18px]" />{business.area}, {business.wilaya}</span>
              <AvailabilityDot value={business.availability} label="Available for orders" />
            </div>
          </div>
          {paused ? <Button size="lg" disabled icon="cake">Not taking orders</Button> : <ButtonLink href={orderLink} size="lg" icon="cake">Request an Order</ButtonLink>}
        </div>
        <dl className="grid gap-5 border-t border-line/60 p-5 text-base sm:grid-cols-2 md:px-8 lg:grid-cols-4">
          <Fact label="Specializations">{business.specialties.join(', ') || 'Pastry'}</Fact>
          <Fact label="Production Capacity">Up to {formatNumber(business.weeklyCapacity)} pieces / week</Fact>
          <Fact label="Delivery & Pickup">{business.deliveryInfo || 'Agreed with the bakery'}</Fact>
          <Fact label="Lead Time">{business.leadDaysMin}–{business.leadDaysMax} days notice</Fact>
        </dl>
      </section>

      <nav aria-label="Profile sections" className="flex gap-1 no-scrollbar overflow-x-auto border-b-2 border-line/60">
        {Object.entries(TABS).map(([key, label]) => (
          <button key={key} type="button" aria-current={tab === key ? 'true' : undefined} onClick={() => goTo(key as keyof typeof TABS)} className={cn('min-h-11 shrink-0 rounded-t-field px-5 text-sm font-semibold', tab === key ? 'bg-primary text-white' : 'hover:bg-tonal-soft')}>{label}</button>
        ))}
      </nav>

      <section id="products" aria-label={TABS.products} className="scroll-mt-24">
        {business.products.length ? (
          <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {business.products.map((product) => (
              <li key={product.id} className="card flex flex-col overflow-hidden">
                <Photo src={product.imageUrl} alt={product.name} className="h-44 w-full" />
                <div className="flex flex-1 flex-col gap-2 p-5">
                  <h3 className="font-bold">{product.name}</h3><p className="text-sm text-muted">{product.description}</p>
                  <div className="mt-auto flex items-center justify-between gap-3 pt-1"><p className="text-sm font-bold text-primary">{priceText(product)}{product.minQuantity > 1 && <span className="font-medium text-muted"> • Min {product.minQuantity}</span>}</p>
                    {!paused && <ButtonLink variant="outline" size="sm" href={`${orderLink}&item=${encodeURIComponent(product.name)}&quantity=${product.minQuantity}`}>Order this</ButtonLink>}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : <Empty title="No products listed yet" className="card" action={!paused && <ButtonLink href={orderLink}>Describe what you want</ButtonLink>}>This bakery works from custom requests.</Empty>}
      </section>

      <section id="portfolio" className="card scroll-mt-24 p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-line/50 pb-4"><h2 className="flex items-center gap-2.5 text-xl font-bold"><Icon name="photo_library" className="size-6 text-primary" />Business Portfolio</h2><Badge>Curated by {business.name}</Badge></div>
        {business.portfolio.length ? (
          <ul className="grid grid-cols-2 gap-4 md:grid-cols-3">
            {business.portfolio.map((item) => (
              <li key={item.id} className="group relative"><Photo src={item.mediaUrl} video={item.mediaType === 'video'} alt={item.title} className="h-36 w-full rounded-field md:h-48" />
                <div className="mt-1 flex items-center justify-between gap-2"><p className="truncate text-2sm font-semibold">{item.title}</p><IconButton name="flag" label={`Report ${item.title}`} className="size-9 text-muted" onClick={() => startReport({ target: 'portfolio_photo', targetId: item.id })} /></div>
              </li>
            ))}
          </ul>
        ) : <Empty icon="photo_library" title="No photos yet">Sample photos are sent to you before any baking starts.</Empty>}
      </section>

      <section id="moments" className="scroll-mt-24 rounded-card border border-line/40 bg-cream p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-line/40 pb-4"><h2 className="flex items-center gap-2.5 text-xl font-bold"><Icon name="verified_fill" className="size-6" />Customer Moments</h2><p className="text-sm text-muted">Real photos & reviews posted only after completed orders</p></div>
        {business.moments.length
          ? <div className="grid gap-6 md:grid-cols-2">{business.moments.map((review) => <Moment key={review.id} review={review} onReport={() => startReport({ target: 'review', targetId: review.id })} />)}</div>
          : <Empty icon="reviews" title="No moments yet">Reviews appear here after the first completed order.</Empty>}
      </section>
      {report && <ReportDialog target={report} onClose={() => setReport(null)} />}
    </Container>
  );
}
