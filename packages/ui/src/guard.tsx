'use client';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import type { Me, Role } from '@delica/shared';
import { useMe, useSession } from './data';
import { Button, Empty, Failed, LoadingRows } from './ui';

/** Decides what is shown. The API checks the role again on every request. */
export function Guard({ roles, login, children }: { roles: Role[]; login: string; children: (me: Me) => ReactNode }) {
  const { data: me, error, refetch } = useMe();
  const session = useSession();
  const router = useRouter();
  const path = usePathname();
  const signedOut = me === null;
  useEffect(() => {
    if (signedOut) router.replace(`${login}?next=${encodeURIComponent(path + window.location.search)}`);
  }, [signedOut, router, login, path]);

  if (me === undefined && error) return <Failed error={error} retry={() => void refetch()} />;
  if (!me) return <div role="status" aria-label="Loading" className="mx-auto w-full max-w-3xl p-8"><LoadingRows /></div>;
  if (!roles.includes(me.role)) {
    return <Empty icon="lock" title="This page is for another type of account" action={<Button onClick={() => void session.end()}>Sign out</Button>}>You are signed in as {me.fullName}.</Empty>;
  }
  return children(me);
}
/** Inside a Guard there is always a signed-in person. */
export const useUser = () => useMe().data as Me;
