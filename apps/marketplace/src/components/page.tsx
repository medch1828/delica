import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@delica/ui/utils';
import { Icon } from '@delica/ui';

export const Container = ({ className, children }: { className?: string; children: ReactNode }) => <div className={cn('mx-auto w-full max-w-[1280px] px-4 md:px-8', className)}>{children}</div>;
export const PageTitle = ({ title, children, action, back }: { title: ReactNode; children?: ReactNode; action?: ReactNode; back?: { href: string; label: string } }) => (
  <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
    <div>
      {back && <Link href={back.href} className="mb-2 inline-flex min-h-8 items-center gap-1 text-xs font-semibold text-primary hover:underline"><Icon name="chevron_left" className="size-4" />{back.label}</Link>}
      <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
      {children && <p className="mt-1 text-sm text-muted">{children}</p>}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);
export const SectionTitle = ({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) => (
  <div className="mb-5 flex items-end justify-between gap-4">
    <div><h2 className="text-2xl font-bold">{title}</h2>{children && <p className="text-sm text-muted">{children}</p>}</div>
    {action && <div className="shrink-0 text-sm font-semibold text-primary">{action}</div>}
  </div>
);
