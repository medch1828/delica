import { ICON_PATHS } from './icon-paths';
import { cn } from '../utils';

export type IconName = keyof typeof ICON_PATHS;
/** Decorative unless a label is given. */
export const Icon = ({ name, className, label }: { name: IconName; className?: string; label?: string }) => (
  <svg viewBox="0 -960 960 960" fill="currentColor" className={cn('size-5 shrink-0', className)} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
    <path d={ICON_PATHS[name]} />
  </svg>
);
