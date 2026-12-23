import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../utils';
import { Icon, type IconName } from './icon';

const VARIANTS = {
  primary: 'bg-primary text-white hover:bg-primary-hover',
  ai: 'bg-ai text-white hover:bg-deep',
  deep: 'bg-deep text-white hover:bg-ai',
  dark: 'bg-sidebar text-white hover:bg-ink',
  outline: 'border border-primary text-primary hover:bg-tonal-soft',
  quiet: 'border border-line bg-surface text-ink hover:bg-tonal-soft',
  tonal: 'bg-tonal text-ink hover:bg-tonal-soft',
  danger: 'border border-red text-red hover:bg-danger',
  text: 'text-primary hover:underline underline-offset-4 px-0',
};
const SIZES = { sm: 'min-h-9 px-3 py-1.5 text-xs', md: 'min-h-11 px-4 py-2 text-sm', lg: 'min-h-12 px-6 py-3 text-sm', touch: 'min-h-14 px-4 py-3 text-md font-bold rounded-card' };

interface Look { variant?: keyof typeof VARIANTS; size?: keyof typeof SIZES; icon?: IconName; iconEnd?: IconName; children?: ReactNode }
const look = ({ variant = 'primary', size = 'md' }: Look, className?: string) => cn(
  'inline-flex items-center justify-center gap-2 rounded-control text-center font-semibold transition-colors disabled:border-transparent disabled:bg-tonal disabled:text-muted aria-busy:cursor-progress',
  SIZES[size], VARIANTS[variant], className,
);

export function Button({ variant, size, icon, iconEnd, busy, className, children, disabled, type = 'button', ...props }: Look & { busy?: boolean } & ComponentProps<'button'>) {
  return (
    <button type={type} className={look({ variant, size }, className)} disabled={disabled || busy} aria-busy={busy || undefined} {...props}>
      {busy ? <Icon name="autorenew" className="animate-spin" /> : icon && <Icon name={icon} />}
      {children}
      {iconEnd && !busy && <Icon name={iconEnd} />}
    </button>
  );
}
export const ButtonLink = ({ variant, size, icon, iconEnd, className, children, ...props }: Look & ComponentProps<typeof Link>) => (
  <Link className={look({ variant, size }, className)} {...props}>
    {icon && <Icon name={icon} />}
    {children}
    {iconEnd && <Icon name={iconEnd} />}
  </Link>
);
export const IconButton = ({ name, label, className, ...props }: { name: IconName; label: string } & ComponentProps<'button'>) => (
  <button type="button" aria-label={label} title={label} className={cn('inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink transition-colors hover:bg-tonal-soft', className)} {...props}>
    <Icon name={name} />
  </button>
);
