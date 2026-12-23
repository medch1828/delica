'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import type { BakerDashboard, Me } from '@delica/shared';
import { Guard, useUser } from '@delica/ui/guard';
import { Logo } from '@delica/ui/logo';
import { Icon, type IconName } from '@delica/ui';
import { useGet } from '@delica/ui/data';
import { cn } from '@delica/ui/utils';
import { HelpProvider } from './help';

type Tab = [href: string, label: string, icon: IconName, iconOn: IconName, also?: RegExp];
const TABS: Tab[] = [
  ['/', 'Home', 'home', 'home_fill'], ['/opportunities', 'Opportunities', 'shopping_bag', 'shopping_bag_fill'], ['/orders', 'Orders', 'receipt_long', 'receipt_long_fill'],
  ['/portfolio', 'Portfolio', 'photo_library', 'photo_library_fill'], ['/more', 'More', 'more_horiz', 'more_horiz', /^\/(profile|feedback|earnings|reputation|notifications|disputes|security)/],
];
const SIMPLE: Tab[] = [TABS[0]!, TABS[2]!, ['/more', 'Settings', 'settings', 'settings', TABS[4]![4]]];
export const isSimple = (me: Me) => me.settings.simpleMode;
export const needsConfirm = (me: Me) => me.settings.confirmActions || me.settings.simpleMode;

function Nav({ simple }: { simple: boolean }) {
  const path = usePathname();
  const { data } = useGet<BakerDashboard>('/baker/dashboard', { every: 30_000 });
  return (
    <nav aria-label="Main" className={cn('fixed inset-x-0 bottom-0 z-30 grid border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:inset-y-0 md:right-auto md:flex md:w-60 md:flex-col md:gap-1 md:border-t-0 md:border-r md:p-4', simple ? 'grid-cols-3' : 'grid-cols-[1fr_1.35fr_1fr_1fr_1fr]')}>
      <div className="mb-6 hidden md:block"><Logo href="/" /></div>
      {(simple ? SIMPLE : TABS).map(([href, label, icon, iconOn, also]) => {
        const on = href === '/' ? path === href : path.startsWith(href) || Boolean(also?.test(path));
        return (
          <Link key={href} href={href} aria-current={on ? 'page' : undefined} className={cn('relative flex min-h-[4.25rem] min-w-0 flex-col items-center justify-center gap-1 text-[max(0.75rem,11px)] font-semibold md:min-h-12 md:flex-row md:justify-start md:gap-3 md:rounded-control md:px-4 md:text-md', on ? 'bg-tonal-soft text-primary' : 'text-muted hover:bg-tonal-soft', simple && 'text-sm')}>
            <Icon name={on ? iconOn : icon} className="size-6" /><span className="max-w-full truncate">{label}</span>
            {href === '/opportunities' && Boolean(data?.opportunities) && <span className="absolute top-1.5 left-[calc(50%+0.5rem)] flex size-[18px] items-center justify-center rounded-full bg-ai text-[11px] text-white md:static md:ml-auto md:size-6">{data!.opportunities}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
/** Applies the "Text Size" and "Simple Mode" settings to the whole page. */
export function useTextSize(me: Me | null | undefined) {
  const size = me?.role !== 'owner' ? 'normal' : me.settings.simpleMode && me.settings.textSize === 'normal' ? 'large' : me.settings.textSize;
  useEffect(() => {
    document.documentElement.dataset.textSize = size;
    return () => { delete document.documentElement.dataset.textSize; };
  }, [size]);
}
function Inside({ children }: { children: ReactNode }) {
  const me = useUser();
  const router = useRouter();
  useTextSize(me);
  const waiting = me.business?.status === 'pending' || me.business?.status === 'rejected';
  useEffect(() => { if (waiting) router.replace('/onboarding'); }, [waiting, router]);
  if (waiting) return null;
  const simple = isSimple(me);
  return (
    <HelpProvider label={simple ? 'AI Help (Darija)' : 'AI Help'} className="bottom-[calc(5.25rem+env(safe-area-inset-bottom))] md:right-8 md:bottom-8">
      <Nav simple={simple} />
      <main className="mx-auto max-w-[560px] px-4 pt-4 pb-40 md:ml-60 md:max-w-none md:px-8 md:pb-28"><div className="md:mx-auto md:max-w-3xl">
        {me.business?.status === 'suspended' && <p role="alert" className="mb-4 flex gap-3 rounded-card bg-danger p-4 text-sm text-on-danger"><Icon name="block" /><span><b className="block">Your kitchen is suspended.</b>{me.business.statusReason ?? 'You receive no new orders.'} You can still finish your current orders.</span></p>}
        {children}
      </div></main>
    </HelpProvider>
  );
}
export const BakerShell = ({ children }: { children: ReactNode }) => <Guard roles={['owner']} login="/login">{() => <Inside>{children}</Inside>}</Guard>;
