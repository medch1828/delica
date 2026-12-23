'use client';
import { createContext, use, useEffect, useRef, useState, type ReactNode } from 'react';
import { answerBaker, type AnswerMode, type BakerOrder, type Page } from '@delica/shared';
import { Icon, IconButton, Input, Select } from '@delica/ui';
import { useGet } from '@delica/ui/data';
import { useDictation, useSpeech } from '@/lib/speech';
import { cn } from '@delica/ui/utils';
import { Rich, factsOf } from './ui';

export const ACTIVE_ORDERS = '/baker/orders?filter=active&limit=50';
const HelpContext = createContext<{ order: BakerOrder | null; setOrder: (order: BakerOrder | null) => void }>({ order: null, setOrder: () => {} });
/** The page someone is looking at tells the assistant which order they mean. */
export function useHelpOrder(order: BakerOrder | undefined) {
  const { setOrder } = use(HelpContext);
  useEffect(() => { setOrder(order ?? null); return () => setOrder(null); }, [order, setOrder]);
}
const SIGN_IN = 'Dirri **numéro ta3 téléphone** w **PIN** ta3k (4 arqam), w men b3d **Sign In**. Ila nsiti el PIN, dirri **Forgot PIN** w nb3atoulek code fi SMS. Ila ma 3andekch compte, dirri **Create New Account**.';
const reply = (question: string, order: BakerOrder | null, mode: AnswerMode) =>
  order?.response === 'pending' && mode === 'next' ? 'Sem3i el commande mli7. Ila tqedri tkemmliha fel wa9t, dirri **Accept Order**. Ila la, dirri **Decline**.' : answerBaker(question, order && factsOf(order), mode);

interface Turn { question: string; answer: string }
const CHIPS: [string, AnswerMode][] = [['Simplify', 'simple'], ['Step by step', 'steps'], ['What do I do next?', 'next']];

function Chat({ signedIn, onClose }: { signedIn: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const { order: open } = use(HelpContext);
  const { data } = useGet<Page<BakerOrder>>(signedIn ? ACTIVE_ORDERS : null);
  const orders = [...(open ? [open] : []), ...(data?.data ?? []).filter((o) => o.id !== open?.id)];
  const [chosen, setChosen] = useState<string>();
  const order = orders.find((o) => o.id === chosen) ?? orders[0] ?? null;
  const [turns, setTurns] = useState<Turn[]>(signedIn ? [] : [{ question: 'Kifach ndkhol?', answer: SIGN_IN }]);
  const [text, setText] = useState('');
  const speech = useSpeech();

  useEffect(() => { const dialog = ref.current; dialog?.showModal(); return () => dialog?.close(); }, []);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [turns]);
  const ask = (question: string, mode: AnswerMode = 'normal') => {
    if (!question.trim()) return;
    const answer = signedIn ? reply(question, order, mode) : SIGN_IN;
    setTurns((list) => [...list, { question: question.trim(), answer }]);
    setText('');
    speech.speak(answer);
  };
  const mic = useDictation((said) => ask(said));
  const chip = 'min-h-11 rounded-full bg-tonal px-4 text-2sm font-semibold hover:bg-tonal-soft';
  const last = turns.length - 1;

  return (
    <dialog ref={ref} aria-label="AI Help in Darija" onCancel={(event) => { event.preventDefault(); onClose(); }} className="m-0 h-dvh max-h-none w-full max-w-none bg-page p-0 text-ink md:m-auto md:h-[85dvh] md:max-w-lg md:rounded-panel md:border md:border-line">
      <div className="flex h-full flex-col">
        <header className="flex items-center gap-3 border-b border-line p-4"><span className="flex size-11 items-center justify-center rounded-full bg-ai text-white"><Icon name="mic" /></span><div className="flex-1"><h2 className="text-xl font-bold">AI Help (Darija)</h2><p className="text-xs text-muted">Darija • <span lang="ar">العربية</span> • Français</p></div><IconButton name="close" label="Close help" onClick={onClose} className="size-14 bg-tonal" /></header>
        <div role="log" aria-label="Conversation" className="flex flex-1 flex-col gap-4 overflow-y-auto p-4">
          {orders.length > 1 && <Select label="About which order?" value={order?.id} options={orders.map((o) => [o.id, `#${o.code} · ${o.quantity} ${o.item}`])} onChange={(event) => setChosen(event.target.value)} />}
          {!turns.length && (
            <div className="flex flex-col items-start gap-2"><p className="rounded-card border border-line bg-surface p-4 text-base">Salam! {order ? <>Sa9sini 3la <b>{order.quantity} {order.item}</b>: ch7al, wa9tach, win, wella el khlas.</> : answerBaker('', null)}</p>
              {order && ['Ch7al khasni nwajed?', 'Wa9tach khasni nsellem?', 'Ch7al el khlas?'].map((question) => <button key={question} type="button" className={chip} onClick={() => ask(question)}>“{question}”</button>)}</div>
          )}
          {turns.map((turn, i) => (
            <div key={i} className="flex flex-col gap-4">
              <p className="max-w-[85%] self-end rounded-card bg-primary p-4 text-base text-white">“{turn.question}”</p>
              <section className={cn('card p-4', i === last && 'border-2 border-ai')}>
                <div className="mb-3 flex min-h-11 items-center justify-between gap-2"><h3 className="font-bold text-ai">Darija Voice Answer</h3>
                  {i === last && speech.supported && <button type="button" onClick={() => (speech.state === 'playing' ? speech.stop() : speech.speak(turn.answer))} className="flex min-h-11 items-center gap-2 rounded-full bg-ai px-4 text-2sm font-semibold text-white"><Icon name="volume_up" />{speech.state === 'playing' ? 'Speaking…' : 'Listen'}</button>}
                </div>
                {i === last && speech.state === 'playing' && <div aria-hidden className="mb-3 flex h-14 items-center justify-center gap-1.5 rounded-card bg-tonal">{[16, 30, 42, 24, 36, 46, 28, 38, 20, 40, 26, 14].map((height, bar) => <span key={bar} className="w-1.5 animate-pulse rounded-full bg-ai odd:bg-primary" style={{ height, animationDelay: `${bar * 90}ms` }} />)}</div>}
                <p lang="ar-Latn" className="text-base whitespace-pre-line"><Rich text={turn.answer} /></p>
                {i === last && <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" className={cn(chip, 'flex items-center gap-1.5')} onClick={() => speech.speak(turn.answer)}><Icon name="replay" />Repeat</button>
                  <button type="button" className={chip} onClick={() => speech.speak(turn.answer, 0.65)}>Slower</button>
                  {signedIn && order && CHIPS.map(([label, mode]) => <button key={mode} type="button" className={chip} onClick={() => ask(label, mode)}>{label}</button>)}
                </div>}
              </section>
            </div>
          ))}
          <div ref={end} />
        </div>
        <form className="flex items-start gap-2 border-t border-line p-3" onSubmit={(event) => { event.preventDefault(); ask(text); }}>
          <Input label="Your question" hideLabel wrapperClass="flex-1" value={text} maxLength={300} placeholder={mic.listening ? 'Rani nesma3…' : 'Ask in Darija, Arabic, or French...'} onChange={(event) => setText(event.target.value)} />
          {mic.supported && !text
            ? <button type="button" aria-label={mic.listening ? 'Stop listening' : 'Speak your question'} aria-pressed={mic.listening} onClick={() => { speech.stop(); mic.toggle(); }} className={cn('flex size-14 shrink-0 items-center justify-center rounded-full bg-ai text-white', mic.listening && 'animate-pulse')}><Icon name="mic" className="size-6" /></button>
            : <button type="submit" aria-label="Send" className="flex size-14 shrink-0 items-center justify-center rounded-full bg-ai text-white"><Icon name="send" className="size-6" /></button>}
        </form>
      </div>
    </dialog>
  );
}
export function HelpProvider({ children, signedIn = true, label = 'AI Help', className }: { children: ReactNode; signedIn?: boolean; label?: string; className?: string }) {
  const [order, setOrder] = useState<BakerOrder | null>(null);
  const [open, setOpen] = useState(false);
  return (
    <HelpContext value={{ order, setOrder }}>
      {children}
      <button type="button" onClick={() => setOpen(true)} className={cn('fixed right-4 bottom-4 z-20 flex min-h-13 items-center gap-2 rounded-full bg-ai px-5 text-md font-bold text-white shadow-lg hover:bg-deep', className)}><Icon name="mic" className="size-6" />{label}</button>
      {open && <Chat signedIn={signedIn} onClose={() => setOpen(false)} />}
    </HelpContext>
  );
}
