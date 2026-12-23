'use client';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { initials } from '@delica/shared';
import { cn } from '../utils';
import { Icon, type IconName } from './icon';

const TONES = {
  success: 'bg-success text-on-success', bright: 'bg-success-bright text-on-success', warning: 'bg-warning text-on-warning', warm: 'bg-warning-warm text-on-warning',
  danger: 'bg-danger text-on-danger', tonal: 'bg-tonal text-ink', solid: 'bg-primary text-white', ai: 'bg-ai text-white',
};
export type Tone = keyof typeof TONES;
export const Badge = ({ tone = 'tonal', icon, className, children }: { tone?: Tone; icon?: IconName; className?: string; children: ReactNode }) => (
  <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold', TONES[tone], className)}>{icon && <Icon name={icon} className="size-4" />}{children}</span>
);

/** Shows a calm placeholder when a photo is missing or cannot be loaded. */
export function Photo({ src, alt, className, eager, video }: { src: string | null | undefined; alt: string; className?: string; eager?: boolean; video?: boolean }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!src || failed === src) {
    return <span role="img" aria-label={alt} className={cn('flex items-center justify-center bg-tonal text-line', className)}><Icon name="cake" className="size-1/4 max-h-10 min-h-5" /></span>;
  }
  if (video) return <video src={src} controls playsInline preload="metadata" aria-label={alt} className={cn('bg-sidebar object-contain', className)} />;
  // eslint-disable-next-line @next/next/no-img-element -- uploads are already resized to WebP by the API
  return <img src={src} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" onError={() => setFailed(src)} className={cn('object-cover', className)} />;
}
export const Avatar = ({ src, name, className }: { src?: string | null; name: string; className?: string }) => src
  ? <Photo src={src} alt="" className={cn('size-11 shrink-0 rounded-full border border-line', className)} />
  : <span aria-hidden className={cn('flex size-11 shrink-0 items-center justify-center rounded-full bg-tonal text-sm font-bold text-primary', className)}>{initials(name)}</span>;

export const Stars = ({ value, className }: { value: number; className?: string }) => (
  <span role="img" aria-label={`${value} out of 5 stars`} className={cn('flex gap-0.5 text-star', className)}>
    {[1, 2, 3, 4, 5].map((star) => <Icon key={star} name={star <= Math.round(value) ? 'star_fill' : 'star'} className="size-4" />)}
  </span>
);
export const Rating = ({ value, count }: { value: number; count: number }) => (
  <span className="inline-flex items-center gap-1.5 text-sm">
    <Icon name="star_fill" className="size-[18px] text-star" />
    {count ? <><b>{value.toFixed(1)}</b> <span className="text-muted">({count} verified review{count === 1 ? '' : 's'})</span></> : <span className="text-muted">No reviews yet</span>}
  </span>
);
export const Progress = ({ value, label, className }: { value: number; label: string; className?: string }) => (
  <div role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} className={cn('h-3 overflow-hidden rounded-full bg-tonal', className)}>
    <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
  </div>
);
export const Fact = ({ label, children, className }: { label: string; children: ReactNode; className?: string }) => (
  <div className={className}><dt className="text-xs font-medium text-muted">{label}</dt><dd className="font-bold break-words">{children}</dd></div>
);
export const Card = ({ className, ...props }: ComponentProps<'section'>) => <section className={cn('card p-5', className)} {...props} />;
export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cn('animate-pulse rounded-card bg-tonal-soft', className)} />;
