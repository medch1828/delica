'use client';
import type { ReactNode } from 'react';
import type { ApiError } from '../api';
import { dismiss, useToasts } from '../toast';
import { cn } from '../utils';
import { Button } from './button';
import { Skeleton } from './display';
import { Icon, type IconName } from './icon';

export const Empty = ({ icon = 'cake', title, children, action, className }: { icon?: IconName; title: string; children?: ReactNode; action?: ReactNode; className?: string }) => (
  <div className={cn('flex flex-col items-center gap-2 px-6 py-12 text-center', className)}>
    <span className="mb-1 flex size-14 items-center justify-center rounded-full bg-tonal text-primary"><Icon name={icon} className="size-7" /></span>
    <h3 className="text-lg font-bold">{title}</h3>
    {children && <p className="max-w-sm text-sm text-muted">{children}</p>}
    {action && <div className="mt-3">{action}</div>}
  </div>
);
export const Failed = ({ error, retry, className }: { error: ApiError | null; retry?: () => void; className?: string }) => (
  <div role="alert" className={cn('flex flex-col items-center gap-2 px-6 py-12 text-center', className)}>
    <span className="mb-1 flex size-14 items-center justify-center rounded-full bg-danger text-red"><Icon name={error?.status === 0 ? 'wifi_off' : error?.status === 404 ? 'search' : 'error'} className="size-7" /></span>
    <h3 className="text-lg font-bold">{error?.status === 0 ? 'You are offline' : error?.status === 404 ? 'Not found' : 'This did not load'}</h3>
    <p className="max-w-sm text-sm text-muted">{error?.message}</p>
    {retry && error?.status !== 404 && <Button variant="outline" icon="autorenew" className="mt-3" onClick={retry}>Try again</Button>}
  </div>
);

interface Loadable<T> { data?: T; error: ApiError | null; refetch: () => unknown }
/** Loading, error and content for one request. Keeps showing old content when a background refresh fails. */
export function Loaded<T>({ query, loading, children }: { query: Loadable<T>; loading?: ReactNode; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) return children(query.data);
  if (query.error) return <Failed error={query.error} retry={() => void query.refetch()} />;
  return <div role="status" aria-label="Loading">{loading ?? <LoadingRows />}</div>;
}
export const LoadingRows = ({ rows = 3, className = 'h-24' }: { rows?: number; className?: string }) => (
  <div className="flex flex-col gap-4">{Array.from({ length: rows }, (_, i) => <Skeleton key={i} className={className} />)}</div>
);

interface Pages<T> { rows?: T[]; error: ApiError | null; refetch: () => unknown; hasNextPage: boolean; isFetchingNextPage: boolean; fetchNextPage: () => unknown }
export function LoadedPages<T>({ query, loading, empty, children }: { query: Pages<T>; loading?: ReactNode; empty: ReactNode; children: (rows: T[]) => ReactNode }) {
  return (
    <Loaded query={{ ...query, data: query.rows }} loading={loading}>
      {(rows) => rows.length ? (
        <>
          {children(rows)}
          {query.hasNextPage && <div className="flex justify-center p-4"><Button variant="quiet" busy={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>Show more</Button></div>}
        </>
      ) : empty}
    </Loaded>
  );
}

export function Toaster() {
  const toasts = useToasts();
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-24 z-50 flex flex-col items-center gap-2 sm:bottom-6">
      {toasts.map(({ id, text, tone }) => (
        <div key={id} role={tone === 'danger' ? 'alert' : undefined} className={cn('pointer-events-auto flex max-w-md animate-in items-center gap-3 rounded-control py-2 pr-2 pl-4 text-sm font-semibold shadow-lg', tone === 'danger' ? 'bg-on-danger text-white' : 'bg-sidebar text-white')}>
          <Icon name={tone === 'danger' ? 'error' : 'check_circle'} />{text}
          <button type="button" aria-label="Close message" onClick={() => dismiss(id)} className="flex size-8 items-center justify-center rounded-full hover:bg-white/15"><Icon name="close" className="size-4" /></button>
        </div>
      ))}
    </div>
  );
}
