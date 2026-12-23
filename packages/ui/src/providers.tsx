'use client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { ApiError } from './api';
import { Icon, Toaster } from './ui';

const subscribe = (listener: () => void) => {
  addEventListener('online', listener);
  addEventListener('offline', listener);
  return () => { removeEventListener('online', listener); removeEventListener('offline', listener); };
};
const useOnline = () => useSyncExternalStore(subscribe, () => navigator.onLine, () => true);

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 10_000,
        // Only problems that can go away by themselves are tried again.
        retry: (count, error) => count < 2 && (!(error instanceof ApiError) || error.status === 0 || error.status >= 500),
      },
    },
  }));
  const online = useOnline();
  useEffect(() => {
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => undefined); // Some browsers refuse it. The website works without.
  }, []);
  return (
    <QueryClientProvider client={client}>
      {!online && <p role="status" className="sticky top-0 z-50 flex items-center justify-center gap-2 bg-warning px-4 py-2 text-xs font-semibold text-on-warning"><Icon name="wifi_off" className="size-4" />You are offline. Changes are sent when you are back online.</p>}
      {children}
      <Toaster />
    </QueryClientProvider>
  );
}
