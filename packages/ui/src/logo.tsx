import Link from 'next/link';
import { cn } from './utils';

/* eslint-disable @next/next/no-img-element -- small local SVG files */
export const LogoTile = ({ className }: { className?: string }) => (
  <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-primary', className)}><img src="/brand/mark.svg" alt="" width={34} height={31} className="h-[78%] w-[85%] object-contain" /></span>
);
export const Logo = ({ href = '/', cream }: { href?: string; cream?: boolean }) => (
  <Link href={href} aria-label="Delica, home" className="flex shrink-0 items-center gap-3">
    <LogoTile className={cream ? 'border border-white/15' : undefined} />
    <img src={cream ? '/brand/wordmark-cream.svg' : '/brand/wordmark.svg'} alt="" width={110} height={37} />
  </Link>
);
export const Mascot = ({ mood = 'happy', className }: { mood?: 'happy' | 'dreamy' | 'love'; className?: string }) => <img src={`/brand/mascot-${mood}.svg`} alt="" className={cn('h-36 w-auto', className)} />;
