'use client';
import Link from 'next/link';
import { Fragment, type ReactNode } from 'react';
import { type BakerOrder, type BakerOrderFacts } from '@delica/shared';
import { LogoTile } from '@delica/ui/logo';
import { Icon, type IconName } from '@delica/ui';
import { CHARS_PER_SECOND, useSpeech } from '@/lib/speech';
import { cn } from '@delica/ui/utils';

export const factsOf = (o: BakerOrder): BakerOrderFacts => ({
  item: o.item, quantity: o.quantity, unit: o.unit, amount: o.amount, deadlineAt: o.deadlineAt, area: o.area, requirements: o.requirements, sampleApproved: o.canStart, started: o.productionStatus !== 'not_started',
});
/** Shows **important words** in bold. */
export const Rich = ({ text }: { text: string }) => text.split('**').map((part, i) => (i % 2 ? <b key={i}>{part}</b> : <Fragment key={i}>{part}</Fragment>));

/** The "Explain" pill: reads what this page is for, and shows the same words. */
export function Explain({ text, label = 'Explain' }: { text: string; label?: string }) {
  const { state, speak, stop, supported } = useSpeech();
  const on = state === 'playing';
  return (
    <div className="contents">
      <button type="button" aria-pressed={on} onClick={() => (on ? stop() : speak(text))} disabled={!supported} className={cn('inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-full border border-line bg-tonal px-4 text-2sm font-semibold disabled:hidden', on && 'bg-ai text-white')}>
        <Icon name={on ? 'close' : 'volume_up'} />{on ? 'Stop' : label}
      </button>
      {on && <p role="status" className="order-last w-full basis-full rounded-control bg-tonal p-3 text-sm">{text}</p>}
    </div>
  );
}
interface HeadProps { title: string; note?: ReactNode; back?: string; explain?: string; end?: ReactNode; logo?: boolean }
export const PageHead = ({ title, note, back, explain, end, logo }: HeadProps) => (
  <header className="mb-4 flex flex-wrap items-center gap-3">
    {back && <Link href={back} aria-label="Go back" className="flex size-14 shrink-0 items-center justify-center rounded-full border border-line bg-surface hover:bg-tonal-soft"><Icon name="arrow_back" className="size-6" /></Link>}
    {logo && <LogoTile className="size-13 rounded-control" />}
    <div className="min-w-0 flex-1">
      {back ? <><p className="text-2sm text-muted">{note}</p><h1 className="text-xl font-bold">{title}</h1></> : <><h1 className="text-2xl font-bold">{title}</h1>{note && <p className="text-sm text-muted">{note}</p>}</>}
    </div>
    {end}{explain && <Explain text={explain} />}
  </header>
);
export const CountDot = ({ children }: { children: number }) => <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ai text-sm font-bold text-white">{children}</span>;

export const BigLink = ({ href, icon, title, note, tone = 'plain', iconClass }: { href: string; icon: IconName; title: string; note?: string; tone?: 'solid' | 'strong' | 'plain'; iconClass?: string }) => (
  <Link href={href} className={cn('card flex min-h-20 items-center gap-4 p-5', tone === 'solid' && 'border-primary bg-primary text-white', tone === 'strong' && 'border-2 border-primary')}>
    <Icon name={icon} className={cn('size-9', tone === 'solid' ? '' : 'text-primary', iconClass)} />
    <span className="flex-1"><b className="block text-xl">{title}</b>{note && <span className={cn('text-md', tone === 'solid' ? 'opacity-90' : 'text-muted')}>{note}</span>}</span>
    <Icon name="arrow_forward" className="size-7" />
  </Link>
);

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const RATES = [1, 0.75, 1.25];
/** The Darija explanation with its player. */
export function DarijaPlayer({ text, speech, rate, onRate }: { text: string; speech: ReturnType<typeof useSpeech>; rate: number; onRate: (rate: number) => void }) {
  const total = Math.max(3, text.length / CHARS_PER_SECOND / rate);
  const at = Math.min(speech.elapsed, total);
  const button = 'flex min-h-12 items-center justify-center gap-1 rounded-control border border-line bg-surface px-1 text-2sm font-semibold disabled:text-muted';
  return (
    <section aria-label="Darija explanation" className="card border-2 border-ai p-4">
      <div className="mb-3 flex items-center justify-between gap-2"><h2 className="flex items-center gap-2 text-lg font-bold text-ai"><Icon name="record_voice_over" className="size-6" />Darija Explanation</h2><span className="rounded-full bg-tonal px-2.5 py-1 text-xs font-semibold">Voice + Text</span></div>
      <p lang="ar-Latn" className="px-2 text-base">“{text}”</p>
      {speech.supported ? (
        <div className="mt-4 rounded-card bg-tonal p-3">
          <div className="h-2 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-ai transition-[width] duration-300 ease-linear" style={{ width: `${(at / total) * 100}%` }} /></div>
          <p className="mt-1.5 mb-2 flex justify-between text-xs text-muted"><span>{clock(at)}</span><span>{clock(total)}</span></p>
          <div className="grid grid-cols-4 gap-2">
            <button type="button" className={cn(button, 'border-ai bg-ai text-white disabled:text-white/80')} disabled={speech.state === 'playing'} onClick={() => (speech.state === 'paused' ? speech.resume() : speech.speak(text, rate))}><Icon name="play_arrow" />Play</button>
            <button type="button" className={button} disabled={speech.state !== 'playing'} onClick={speech.pause}><Icon name="pause" className="max-[430px]:hidden" />Pause</button>
            <button type="button" className={button} onClick={() => speech.speak(text, rate)}><Icon name="replay" className="max-[430px]:hidden" />Replay</button>
            <button type="button" className={button} aria-label={`Speed ${rate}. Change`} onClick={() => { const next = RATES[(RATES.indexOf(rate) + 1) % RATES.length]!; onRate(next); if (speech.state !== 'idle') speech.speak(text, next); }}><Icon name="speed" className="max-[430px]:hidden" />{rate.toFixed(rate % 1 ? 2 : 1)}x</button>
          </div>
        </div>
      ) : <p className="mt-3 rounded-control bg-tonal p-3 text-sm">This browser cannot read aloud. Open Delica in Chrome or Safari to listen.</p>}
    </section>
  );
}
