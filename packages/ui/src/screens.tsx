'use client';
import { useEffect, type ReactNode } from 'react';
import { Logo, Mascot } from './logo';
import { Button, ButtonLink } from './ui';

const Screen = ({ title, note, full, logo, children }: { title: string; note: string; full?: boolean; logo?: boolean; children: ReactNode }) => (
  <main className={`flex flex-col items-center justify-center gap-5 p-6 text-center ${full ? 'min-h-dvh' : 'min-h-[70dvh]'}`}>
    {logo && <Logo />}<Mascot mood="dreamy" />
    <h1 className="text-2xl font-bold">{title}</h1>
    <p className="max-w-sm text-sm text-muted">{note}</p>
    {children}
  </main>
);

export function ErrorScreen({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return <Screen title="Something did not load" note="This is on our side. Nothing you entered was lost."><Button onClick={reset} icon="autorenew">Try again</Button></Screen>;
}
export const NotFoundScreen = () => (
  <Screen full logo title="This page is not here" note="The link may be old, or the address has a small mistake."><ButtonLink href="/">Go to the home page</ButtonLink></Screen>
);
/** Kept on the device by the service worker, and shown when a page cannot be reached. */
export const OfflineScreen = ({ note = 'Check your connection.' }: { note?: string }) => (
  <Screen full title="You are offline" note={note}>
    {/* A plain link, so the browser really tries the network again. */}
    <a href="" className="inline-flex min-h-11 items-center rounded-control bg-primary px-6 text-sm font-semibold text-white">Try again</a>
  </Screen>
);
