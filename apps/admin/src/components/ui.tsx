'use client';
import { useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { ComponentProps, ReactNode } from 'react';
import { Button } from '@delica/ui';
import { post, refreshPaths } from '@delica/ui/data';
import { toast } from '@delica/ui/toast';
import { cn } from '@delica/ui/utils';

/** Filters and the open row live in the address, so a page can be shared, reloaded and reached with Back. */
export function useFilters() {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  return {
    get: (name: string) => params.get(name) ?? '',
    set: (changes: Record<string, string>) => {
      const next = new URLSearchParams(params);
      for (const [name, value] of Object.entries(changes)) if (value) next.set(name, value); else next.delete(name);
      router.replace(`${path}?${next}`, { scroll: false });
    },
  };
}
/** Sends an admin action and loads every admin list again. Errors go back to the dialog that asked for the reason. */
export function useAct() {
  const client = useQueryClient();
  return async <T,>(path: string, body: object, done: string) => {
    const result = await post<T>(path, body);
    toast(done);
    void refreshPaths(client, ['/admin']);
    return result;
  };
}

export const Panel = ({ title, note, end, className, children }: { title?: ReactNode; note?: ReactNode; end?: ReactNode; className?: string; children: ReactNode }) => (
  <section className={cn('card overflow-hidden', className)}>
    {title && <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"><div><h2 className="text-lg font-semibold">{title}</h2>{note && <p className="text-2sm text-muted">{note}</p>}</div>{end}</div>}
    {children}
  </section>
);
/** A header ending with "|" is aligned to the right. */
export const Table = ({ heads, children, label }: { heads: string[]; children: ReactNode; label: string }) => (
  <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={label}>
    <table className="w-full min-w-[640px] xl:min-w-[500px] border-collapse text-2sm">
      <thead className="border-y border-line bg-tonal text-left text-xs text-muted first:border-t-0"><tr>{heads.map((head) => <th key={head} scope="col" className={cn('px-3 py-2.5 font-semibold first:pl-4 last:pr-4', head.endsWith('|') && 'text-right')}>{head.replace('|', '')}</th>)}</tr></thead>
      <tbody className="divide-y divide-line">{children}</tbody>
    </table>
  </div>
);
export const Td = ({ right, className, ...props }: { right?: boolean } & ComponentProps<'td'>) => <td className={cn('px-3 py-3 align-middle first:pl-4 last:pr-4', right && 'text-right', className)} {...props} />;
export const Tabs = ({ value, options, onChange }: { value: string; options: [value: string, label: string, count?: number][]; onChange: (value: string) => void }) => (
  <div role="group" aria-label="Filter" className="no-scrollbar mb-4 flex w-fit max-w-full gap-1 overflow-x-auto rounded-control border border-line bg-surface p-1">
    {options.map(([key, label, count]) => <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)} className={cn('min-h-8 shrink-0 rounded-field px-3 text-xs font-semibold', value === key ? 'bg-primary text-white' : 'text-muted hover:bg-tonal-soft')}>{label}{count !== undefined && ` (${count})`}</button>)}
  </div>
);
/** A list with details beside it. Phones show one at a time. */
export const Split = ({ list, detail, open, onBack, className }: { list: ReactNode; detail: ReactNode; open: boolean; onBack: () => void; className?: string }) => (
  <div className={cn('grid items-start gap-5 xl:grid-cols-[minmax(0,1.42fr)_minmax(0,1fr)]', className)}>
    <div className={cn('min-w-0', open && 'max-xl:hidden')}>{list}</div>
    <div className={cn('min-w-0', !open && 'max-xl:hidden')}><Button variant="text" size="sm" icon="arrow_back" className="mb-2 xl:hidden" onClick={onBack}>Back to the list</Button>{detail}</div>
  </div>
);
export const Label = ({ children }: { children: ReactNode }) => <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">{children}</h3>;
export const Info = ({ label, children, mono }: { label: string; children: ReactNode; mono?: boolean }) => <div><dt className="text-xs font-semibold text-muted">{label}</dt><dd className={cn('text-2sm break-words', mono && 'font-mono')}>{children}</dd></div>;
export const Mono = ({ children, className }: { children: ReactNode; className?: string }) => <span className={cn('font-mono text-xs', className)}>{children}</span>;
