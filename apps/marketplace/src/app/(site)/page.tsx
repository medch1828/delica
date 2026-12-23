import Link from 'next/link';
import type { HomeData } from '@delica/shared';
import { BakeryCard } from '@/components/bakery';
import { Container, SectionTitle } from '@/components/page';
import { Avatar, Badge, Button, Empty, Icon, Photo, type IconName } from '@delica/ui';
import { LEVELS, priceText } from '@delica/shared';
import { serverGet } from '@/lib/server';

export const dynamic = 'force-dynamic';

const STEPS: [IconName, string, string][] = [
  ['edit_note', '1. Describe your order', 'Share flavors, quantity, date, and inspiration photos.'],
  ['auto_awesome', '2. AI matches bakeries', 'We match one atelier or split large orders across trusted bakers.'],
  ['photo_camera', '3. Approve samples', 'Review sample photos from each bakery before full production.'],
  ['local_shipping', '4. Receive & share', 'Track preparation live and post a verified Customer Moment.'],
];
const POPULAR = [['Engagement Baklawa', 'baklawa'], ['Event Cupcakes', 'cupcakes'], ['Wedding Cakes', 'wedding cake']] as const;

export default async function HomePage() {
  const home = (await serverGet<HomeData>('/home'))!;
  return (
    <>
      <section className="border-b border-line/60 bg-surface">
        <Container className="grid items-center gap-10 py-8 lg:grid-cols-[1fr_480px] lg:gap-12 lg:pb-16">
          <div className="flex flex-col items-start gap-6">
            <Badge className="border border-line/60 text-primary">100% Independent Algerian Bakeries & Pâtisseries</Badge>
            <h1 className="max-w-xl text-3xl font-extrabold sm:text-hero">Custom pastries crafted by Algeria’s finest independent bakers</h1>
            <p className="max-w-[620px] text-base text-muted">Discover trusted local pâtisseries, request custom celebration cakes or 500-piece event assortments, approve real sample photos, and follow every bake to your door.</p>
            <form action="/bakeries" role="search" className="flex w-full flex-col gap-2 rounded-card border border-line bg-page p-2 shadow-md sm:flex-row sm:items-center">
              <label className="flex min-h-12 flex-1 items-center gap-3 px-4">
                <Icon name="search" /><span className="sr-only">What are you craving?</span>
                <input name="q" className="w-full bg-transparent text-base outline-none" placeholder="What are you craving? (e.g. Pistachio wedding cake)" />
              </label>
              <Button type="submit" size="lg" iconEnd="arrow_forward">Find Bakeries</Button>
            </form>
            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-muted">
              Popular requests:
              {POPULAR.map(([label, q]) => <Link key={label} href={`/bakeries?q=${encodeURIComponent(q)}`} className="flex min-h-8 items-center rounded-full bg-tonal px-3 text-ink hover:bg-tonal-soft">{label}</Link>)}
            </div>
          </div>
          <figure className="overflow-hidden rounded-panel border border-line/60 bg-surface shadow-md">
            <Photo src="/seed/hero-spread.jpg" alt="A table of Algerian sweets, tarts and baklawa" eager className="h-60 w-full sm:h-96" />
            <figcaption className="flex items-center justify-between gap-4 p-4 text-sm">
              <span><b className="block text-base">AI Collaborative Matching</b><span className="text-muted">Need 500+ pieces? We split large orders across top ateliers.</span></span>
              <Badge>{home.wilayas} Wilayas</Badge>
            </figcaption>
          </figure>
        </Container>
      </section>

      <Container className="py-12">
        <SectionTitle title="Browse by pastry specialty" action={<Link href="/bakeries" className="hover:underline">View all</Link>}>Every category is 100% dedicated to pastry, sweets, and artisan bakery.</SectionTitle>
        <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
          {home.categories.map((category) => (
            <li key={category.id}>
              <Link href={`/bakeries?category=${category.slug}`} className="card flex h-full flex-col overflow-hidden transition-shadow hover:shadow-md">
                <Photo src={category.imageUrl} alt="" className="h-28 w-full sm:h-36" />
                <span className="flex flex-1 flex-col justify-between gap-1 p-4"><b>{category.name}</b><span className="text-2sm text-muted">{category.description}</span></span>
              </Link>
            </li>
          ))}
        </ul>
      </Container>

      <section className="border-y border-line/60 bg-tonal">
        <Container className="py-10">
          <h2 className="mb-6 text-2xl font-bold">How custom orders work</h2>
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(([icon, title, text]) => (
              <li key={title} className="card flex gap-3.5 p-5">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-tonal"><Icon name={icon} /></span>
                <span className="text-sm"><b className="block text-base">{title}</b><span className="text-muted">{text}</span></span>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <Container className="py-12">
        <SectionTitle title="Featured Businesses" action={<Link href="/bakeries?sort=rating" className="hover:underline">Explore all bakeries</Link>}>Top-rated independent pastry ateliers across Algeria</SectionTitle>
        {home.featured.length
          ? <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">{home.featured.map((business) => <li key={business.id}><BakeryCard business={business} /></li>)}</ul>
          : <Empty title="The first bakeries are on their way" className="card">New ateliers appear here as soon as they are verified.</Empty>}

        <div className="mt-12 grid gap-10 lg:grid-cols-[1fr_488px] lg:gap-8">
          <section>
            <SectionTitle title="Popular Cakes & Desserts" action={<Link href="/bakeries" className="hover:underline">See all</Link>} />
            <ul className="grid gap-4 sm:grid-cols-2">
              {home.products.slice(0, 2).map((product) => (
                <li key={product.id}>
                  <Link href={`/bakeries/${product.business.slug}`} className="card block overflow-hidden transition-shadow hover:shadow-md">
                    <Photo src={product.imageUrl} alt="" className="h-40 w-full" />
                    <span className="block p-4"><b className="block">{product.name}</b><span className="text-sm text-muted">{priceText(product)}{product.minQuantity > 1 && ` • Min ${product.minQuantity}`} • {product.business.name}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <SectionTitle title="Recommended for you" action={<span className="text-xs font-medium text-muted">Based on Algiers</span>} />
            <ul className="flex flex-col gap-3">
              {home.recommended.map((business) => (
                <li key={business.id}>
                  <Link href={`/bakeries/${business.slug}`} className="card flex items-center gap-3 p-4 transition-shadow hover:shadow-md">
                    <Avatar src={business.avatarUrl} name={business.name} className="size-12" />
                    <span className="min-w-0 flex-1"><b className="block">{business.name}</b><span className="block truncate text-sm text-muted">{[business.wilaya, business.specialties[0], LEVELS[business.level]].filter(Boolean).join(' • ')}</span></span>
                    <Icon name="chevron_right" className="text-primary" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </Container>
    </>
  );
}
