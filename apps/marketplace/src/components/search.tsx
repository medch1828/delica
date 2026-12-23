'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { LEVELS, WILAYAS, formatNumber, keysOf, type BusinessCard } from '@delica/shared';
import { Button, Chip, Choice, Empty, Icon, LoadedPages, LoadingRows, Select } from '@delica/ui';
import { query } from '@delica/ui/api';
import { usePages } from '@delica/ui/data';
import { cn } from '@delica/ui/utils';
import { BakeryRow } from './bakery';
import { PageTitle } from './page';

const SORTS = { relevance: 'Relevance', rating: 'Highest rated', reviews: 'Most reviews', newest: 'Newest' };
const RATINGS = [['4.5', '4.5+ ★'], ['4', '4.0+ ★'], ['', 'Any']] as const;
const MAX_PRICE = 20_000;
const FILTERS = ['category', 'wilaya', 'minRating', 'level', 'available', 'maxPrice'];

/** Every filter lives in the address, so a search can be shared, bookmarked and reached with the Back button. */
export function SearchPage({ categories }: { categories: { slug: string; name: string }[] }) {
  const router = useRouter();
  const params = useSearchParams();
  const [open, setOpen] = useState(false);
  const get = (name: string) => params.get(name) ?? '';
  const [price, setPrice] = useState(Number(get('maxPrice')) || MAX_PRICE);
  const set = (name: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    router.replace(`/bakeries?${next}`, { scroll: false });
  };
  const list = (name: string) => get(name).split(',').filter(Boolean);
  const toggle = (name: string, value: string) => set(name, (list(name).includes(value) ? list(name).filter((v) => v !== value) : [...list(name), value]).join(','));
  const reset = () => { setPrice(MAX_PRICE); router.replace(get('q') ? `/bakeries?q=${encodeURIComponent(get('q'))}` : '/bakeries', { scroll: false }); };
  const results = usePages<BusinessCard>(`/businesses${query(Object.fromEntries(['q', 'sort', ...FILTERS].map((name) => [name, get(name)])))}`);
  const active = FILTERS.filter((name) => get(name)).length;

  return (
    <>
      <PageTitle title="Pastry Businesses in Algeria" action={
        <div className="flex items-center gap-3">
          <Button variant="quiet" icon="tune" className="lg:hidden" aria-expanded={open} onClick={() => setOpen(!open)}>Filters{active > 0 && ` (${active})`}</Button>
          <span className="hidden text-xs font-medium text-muted sm:inline">Sort by:</span>
          <Select label="Sort by" hideLabel options={SORTS} value={get('sort') || 'relevance'} onChange={(event) => set('sort', event.target.value === 'relevance' ? '' : event.target.value)} wrapperClass="w-40" />
        </div>
      }>
        <span aria-live="polite">{results.rows ? `Showing ${formatNumber(results.total)} verified pastry & bakery atelier${results.total === 1 ? '' : 's'}${get('q') ? ` for “${get('q')}”` : ''}` : 'Searching…'}</span>
      </PageTitle>
      <div className="grid items-start gap-8 lg:grid-cols-[280px_1fr]">
        <aside aria-label="Filters" className={cn('card flex-col gap-5 p-5', open ? 'flex' : 'hidden lg:flex')}>
          <div className="flex items-center justify-between border-b border-line/50 pb-3"><h2 className="font-bold">Filters</h2><button type="button" className="py-1 text-xs font-semibold text-primary hover:underline" onClick={reset}>Reset all</button></div>
          <fieldset><legend className="mb-2 text-sm font-semibold">Pastry Specialization</legend>
            {categories.map(({ slug, name }) => <Choice key={slug} checked={list('category').includes(slug)} onChange={() => toggle('category', slug)}>{name}</Choice>)}
          </fieldset>
          <Select label="Location (Wilaya)" value={get('wilaya')} placeholder="All Algeria" options={WILAYAS.map((w) => [String(w.code), w.name])} onChange={(event) => set('wilaya', event.target.value)} />
          <div role="group" aria-label="Minimum rating"><p className="mb-2 text-sm font-semibold">Minimum Rating</p>
            <div className="flex gap-2">{RATINGS.map(([value, label]) => <Chip key={label} active={get('minRating') === value} onClick={() => set('minRating', value)}>{label}</Chip>)}</div>
          </div>
          <fieldset><legend className="mb-2 text-sm font-semibold">Reputation Level</legend>
            {keysOf(LEVELS).toReversed().map((level) => <Choice key={level} checked={list('level').includes(level)} onChange={() => toggle('level', level)}>{LEVELS[level]}</Choice>)}
          </fieldset>
          <fieldset><legend className="mb-2 text-sm font-semibold">Availability</legend>
            <Choice checked={get('available') === 'true'} onChange={(event) => set('available', event.target.checked ? 'true' : '')}>Accepting custom orders now</Choice>
          </fieldset>
          <label className="block"><span className="mb-2 flex items-center justify-between text-sm font-semibold">Price Tier<span className="text-xs font-medium text-muted">{price < MAX_PRICE ? `Up to ${formatNumber(price)} DZD/kg` : 'Any price'}</span></span>
            <input type="range" min={1000} max={MAX_PRICE} step={500} value={price} className="h-6 w-full accent-primary" aria-valuetext={price < MAX_PRICE ? `Up to ${price} DZD` : 'Any price'}
              onChange={(event) => setPrice(Number(event.target.value))} onPointerUp={() => set('maxPrice', price < MAX_PRICE ? String(price) : '')} onKeyUp={() => set('maxPrice', price < MAX_PRICE ? String(price) : '')} />
          </label>
        </aside>
        <section aria-label="Results" className="flex flex-col gap-5">
          <LoadedPages query={results} loading={<LoadingRows className="h-64" />} empty={
            <Empty icon="search" title="No bakery matches yet" className="card" action={<Button variant="outline" onClick={reset}>Clear the filters</Button>}>Try fewer filters, or another word such as “baklawa” or “cupcakes”.</Empty>
          }>{(rows) => rows.map((business) => <BakeryRow key={business.id} business={business} />)}</LoadedPages>
          <p className="card flex flex-wrap items-center gap-2 p-4 text-sm"><Icon name="auto_awesome" className="text-ai" />Not sure who to pick? <a href="/order/new" className="font-semibold text-primary underline underline-offset-4">Describe your order</a> and we match the bakeries for you.</p>
        </section>
      </div>
    </>
  );
}
