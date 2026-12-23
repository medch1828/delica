'use client';
import { useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { timeAgo, type Me, type NotificationView, type Page } from '@delica/shared';

import { post, refreshPaths, useMe, usePages } from './data';
import { cn } from './utils';
import { Button, Empty, Icon, LoadedPages, type IconName } from './ui';

const ICONS: Record<string, IconName> = { order: 'receipt_long', opportunity: 'shopping_bag', replacement: 'autorenew', sample: 'photo_camera', review: 'star', dispute: 'gavel', announcement: 'campaign', account: 'person', reputation: 'workspace_premium', moderation: 'shield' };
const PATH = '/notifications';

export function useMarkRead() {
  const client = useQueryClient();
  /** The dot disappears at once. If saving fails, the next refresh brings it back. */
  return (id?: string) => {
    let marked = 0;
    client.setQueriesData<InfiniteData<Page<NotificationView>>>({ queryKey: [PATH, 'pages'] }, (cache) => cache && {
      ...cache, pages: cache.pages.map((page) => ({ ...page, data: page.data.map((n) => { if (n.read || (id && n.id !== id)) return n; marked++; return { ...n, read: true }; }) })),
    });
    client.setQueryData<Me | null>(['me'], (me) => me && { ...me, unread: id ? Math.max(0, me.unread - marked) : 0 });
    void post('/notifications/read', id ? { id } : {}).catch(() => refreshPaths(client, [PATH, 'me']));
  };
}
export function Notifications({ limit }: { limit?: number }) {
  const query = usePages<NotificationView>(PATH, 30_000);
  const { data: me } = useMe();
  const router = useRouter();
  const markRead = useMarkRead();
  return (
    <LoadedPages query={limit ? { ...query, hasNextPage: false } : query} empty={<Empty icon="notifications" title="Nothing new" className="card">Updates about your orders appear here.</Empty>}>
      {(rows) => (
        <>
          {!limit && Boolean(me?.unread) && <Button variant="text" icon="check" className="mb-2" onClick={() => markRead()}>Mark all as read</Button>}
          <ul className="card divide-y divide-line/40 overflow-hidden">
            {rows.slice(0, limit).map((n) => (
              <li key={n.id}>
                <button type="button" onClick={() => { if (!n.read) markRead(n.id); if (n.link) router.push(n.link); }} className={cn('flex w-full items-start gap-3 p-4 text-left hover:bg-tonal-soft', !n.read && 'bg-field')}>
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-tonal text-primary"><Icon name={ICONS[n.type] ?? 'notifications'} /></span>
                  <span className="min-w-0 flex-1 text-sm"><b className="block">{n.title}</b><span className="block text-muted">{n.body}</span><span className="text-xs text-muted">{timeAgo(n.createdAt)}</span></span>
                  {!n.read && <span aria-label="Unread" className="mt-2 size-2.5 shrink-0 rounded-full bg-ai" />}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </LoadedPages>
  );
}
