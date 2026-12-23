'use client';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { Me, Page } from '@delica/shared';
import { type ApiError, api, fetchMe, setSignedIn } from './api';
import { toast } from './toast';

/** The address is the cache key, so a change can refresh every list that starts with the same address. */
export const useGet = <T>(path: string | null, options: { every?: number; initialData?: T } = {}) => useQuery<T, ApiError>({
  queryKey: [path], queryFn: ({ signal }) => api<T>(path!, { signal }), enabled: path !== null, refetchInterval: options.every, initialData: options.initialData,
});
export const usePages = <T>(path: string | null, every?: number) => {
  const result = useInfiniteQuery({
    queryKey: [path, 'pages'], enabled: path !== null, refetchInterval: every, initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) => api<Page<T>>(`${path}${pageParam ? `${path!.includes('?') ? '&' : '?'}cursor=${pageParam}` : ''}`, { signal }),
    getNextPageParam: (page) => page.nextCursor,
  });
  return { ...result, error: result.error as ApiError | null, rows: result.data?.pages.flatMap((page) => page.data), total: result.data?.pages[0]?.total ?? 0 };
};
export const refreshPaths = (client: QueryClient, prefixes: string[]) =>
  client.invalidateQueries({ predicate: ({ queryKey }) => prefixes.some((prefix) => String(queryKey[0]).startsWith(prefix)) });

interface SendOptions<I, R> {
  /** Addresses to load again afterwards. */
  refreshes?: string[];
  done?: string;
  onSuccess?: (result: R, input: I) => void;
  /** Return true when the error was shown in the form, so no message pops up. */
  onError?: (error: ApiError, input: I) => boolean | void;
  /** Shows the expected result at once. It is undone if the request fails. */
  optimistic?: { path: string; update: (current: never, input: I) => unknown };
}
export function useSend<I, R = unknown>(send: (input: I) => Promise<R>, { refreshes = [], done, onSuccess, onError, optimistic }: SendOptions<I, R> = {}) {
  const client = useQueryClient();
  return useMutation<R, ApiError, I, { before: unknown }>({
    mutationFn: send,
    onMutate: async (input) => {
      if (!optimistic) return { before: undefined };
      const queryKey = [optimistic.path];
      await client.cancelQueries({ queryKey });
      const before = client.getQueryData(queryKey);
      if (before !== undefined) client.setQueryData(queryKey, optimistic.update(before as never, input));
      return { before };
    },
    onSuccess: (result, input) => {
      if (done) toast(done);
      onSuccess?.(result, input);
    },
    onError: (error, input, context) => {
      if (optimistic && context?.before !== undefined) client.setQueryData([optimistic.path], context.before);
      if (!onError?.(error, input)) toast(error.message, 'danger');
    },
    onSettled: () => refreshPaths(client, refreshes),
  });
}

const ME = ['me'];
export const useMe = () => useQuery<Me | null, ApiError>({ queryKey: ME, queryFn: () => fetchMe<Me>(), staleTime: 30_000, refetchInterval: 60_000 });
export function useSession() {
  const client = useQueryClient();
  return {
    /** Call after a successful sign-in. Anything cached for the previous person is dropped. */
    start: (me: Me) => {
      setSignedIn(true);
      client.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== 'me' });
      client.setQueryData(ME, me);
    },
    update: (me: Me) => client.setQueryData(ME, me),
    end: async () => {
      await api('/auth/logout', { method: 'POST', body: {} }).catch(() => undefined);
      setSignedIn(false);
      client.clear();
    },
  };
}
export const post = <R = unknown>(path: string, body: unknown = {}, key?: string) => api<R>(path, { method: 'POST', body, key });
