import type { Metadata } from 'next';
import { Mascot } from '@delica/ui/logo';
import { Container } from '@/components/page';
import { ButtonLink, Icon, Photo, type IconName } from '@delica/ui';

export const metadata: Metadata = { title: 'About' };
const VALUES: [IconName, string, string][] = [
  ['storefront', 'Independent bakers first', 'Every bakery on Delica is an independent Algerian business, checked by our team before its first order.'],
  ['group', 'Bigger orders, together', 'A wedding for 500 guests is hard for one oven. We split it fairly, so several ateliers can bake it together.'],
  ['photo_camera', 'You see it before it is baked', 'Each bakery sends a sample photo. Full production starts only after you approve it.'],
  ['verified', 'Honest reviews', 'Only delivered orders can be reviewed, and nobody can edit a review afterwards.'],
];
export default function AboutPage() {
  return (
    <Container className="flex flex-col gap-10 py-8">
      <section className="card grid overflow-hidden lg:grid-cols-2">
        <div className="flex flex-col items-start justify-center gap-4 p-6 md:p-10"><h1 className="text-3xl font-bold">Algerian pastry, made by the people who know it best</h1><p className="text-base text-muted">Delica connects families, event planners and companies with independent pastry ateliers across Algeria. You describe the order once, and we find the bakeries that can make it well and on time.</p><ButtonLink href="/order/new" size="lg" icon="cake">Request an order</ButtonLink></div>
        <Photo src="/seed/bakery-interior.jpg" alt="Inside an Algerian bakery" eager className="h-64 w-full lg:h-full" />
      </section>
      <ul className="grid gap-4 md:grid-cols-2">{VALUES.map(([icon, title, text]) => <li key={title} className="card flex gap-4 p-6"><span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-tonal text-primary"><Icon name={icon} /></span><div><h2 className="text-lg font-bold">{title}</h2><p className="text-sm text-muted">{text}</p></div></li>)}</ul>
      <section className="flex flex-col items-center gap-6 rounded-card bg-tonal p-8 text-center md:flex-row md:text-left"><Mascot mood="love" className="h-32" /><div className="flex-1"><h2 className="text-2xl font-bold">Do you bake?</h2><p className="text-sm text-muted">Join with your phone number. The baker app reads orders aloud and explains them in Darija.</p></div><ButtonLink href={`${process.env.KITCHEN_URL}/signup`} size="lg">Register my bakery</ButtonLink></section>
    </Container>
  );
}
