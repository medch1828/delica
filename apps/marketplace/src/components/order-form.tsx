'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { UNITS, adviseCustomer, formatDate, formatDzd, formatNumber, orderSchema, wilayaName, type Me } from '@delica/shared';
import { LoginForm, SignupForm } from '@delica/ui/auth';
import { Badge, Button, Card, Chip, Dialog, Fact, FilePicker, IMAGE_TYPES, Icon, IconButton, Input, Select, Textarea, WilayaSelect } from '@delica/ui';
import { ApiError, api, newKey, upload } from '@delica/ui/api';
import { useMe } from '@delica/ui/data';
import { useForm } from '@delica/ui/form';
import { toast } from '@delica/ui/toast';
import { cn } from '@delica/ui/utils';

const EMPTY = {
  item: '', categoryId: '', quantity: '', unit: 'pieces', guests: '', sizeWeight: '', flavors: '', fillings: '', colors: '', decorations: '', requirements: '',
  budgetMin: '', budgetMax: '', deadlineAt: '', fulfilment: 'delivery', address: '', wilayaCode: '16', instructions: '',
};
type Draft = typeof EMPTY;
const STORE = 'delica:order-draft';
const HELLO = 'Tell me about your event. I can suggest quantities (“250 guests”), add dietary notes, and explain budgets or how large orders are split.';
const localInput = (days: number) => {
  const date = new Date(Date.now() + days * 86_400_000);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
interface Attached { file: File; id?: string }

function Assistant({ draft, onChange }: { draft: Draft; onChange: (change: Partial<Draft>) => void }) {
  const [messages, setMessages] = useState<{ mine: boolean; text: string }[]>([{ mine: false, text: HELLO }]);
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.parentElement?.scrollTo({ top: end.current.offsetTop, behavior: 'smooth' }); }, [messages]);
  const ask = (question: string) => {
    if (!question.trim()) return;
    const { reply, change } = adviseCustomer(question, { item: draft.item, quantity: Number(draft.quantity) || null, guests: Number(draft.guests) || null, requirements: draft.requirements });
    if (change) onChange({ ...(change.quantity && { quantity: String(change.quantity) }), ...(change.guests && { guests: String(change.guests) }), ...(change.requirements && { requirements: change.requirements }) });
    setMessages((list) => [...list, { mine: true, text: question.trim() }, { mine: false, text: reply }]);
    setText('');
  };
  return (
    <aside aria-label="AI Order Assistant" className="card overflow-hidden lg:sticky lg:top-24">
      <div className="flex items-center gap-3 bg-primary p-5 text-white"><Icon name="auto_awesome" className="size-6" /><div><h2 className="font-bold">AI Order Assistant</h2><p className="text-xs opacity-90">Helps describe your cake & portions</p></div></div>
      <div role="log" aria-label="Conversation" className="relative flex max-h-80 min-h-40 flex-col gap-3 overflow-y-auto p-4">
        {messages.map((message, i) => <p key={i} className={cn('max-w-[92%] rounded-control px-3.5 py-2.5 text-2sm', message.mine ? 'self-end bg-tonal' : 'self-start border border-line/60')}>{message.text}</p>)}
        <div ref={end} />
      </div>
      <div className="flex flex-wrap gap-2 px-4 pb-3">{['250 guests', '50 sugar-free', 'How does splitting work?'].map((question) => <Chip key={question} onClick={() => ask(question)}>{question}</Chip>)}</div>
      <form className="flex items-start gap-2 border-t border-line/50 p-3" onSubmit={(event) => { event.preventDefault(); ask(text); }}>
        <Input label="Ask the assistant" hideLabel placeholder="Ask AI to refine flavors or sizing..." value={text} maxLength={300} wrapperClass="flex-1" onChange={(event) => setText(event.target.value)} />
        <Button type="submit" aria-label="Send" className="px-3"><Icon name="send" /></Button>
      </form>
    </aside>
  );
}

export function OrderForm({ categories, bakery, start }: { categories: { id: string; name: string }[]; bakery: { id: string; name: string } | null; start: Partial<Draft> }) {
  const router = useRouter();
  const { data: me } = useMe();
  const form = useForm(orderSchema, { ...EMPTY, ...start });
  const { values, field, set, setValues } = form;
  const [files, setFiles] = useState<Attached[]>([]);
  const [preferred, setPreferred] = useState(bakery);
  const [dialog, setDialog] = useState<'login' | 'signup' | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [ready, setReady] = useState(false);
  /** The same key is sent again after a lost connection, so one request can never create two orders. */
  const key = useRef(newKey());

  // The draft can only be read in the browser, after the page is shown.
  useEffect(() => {
    try {
      const draft = JSON.parse(localStorage.getItem(STORE) ?? 'null') as Draft | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of browser storage
      if (draft) { setValues({ ...EMPTY, ...draft, ...start }); setSaved(true); }
    } catch { localStorage.removeItem(STORE); }
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on the first visit
  }, []);
  useEffect(() => {
    if (!ready || JSON.stringify(values) === JSON.stringify({ ...EMPTY, ...start })) return;
    const timer = setTimeout(() => { localStorage.setItem(STORE, JSON.stringify(values)); setSaved(true); }, 500);
    return () => clearTimeout(timer);
  }, [values, ready, start]);

  const cleaned = () => ({
    guests: values.guests || null, categoryId: values.categoryId || null, budgetMin: values.budgetMin || 0, preferredBusinessId: preferred?.id ?? null,
    deadlineAt: values.deadlineAt ? new Date(values.deadlineAt).toISOString() : '',
  });
  const submit = async (user: Me | null | undefined) => {
    const body = form.check(cleaned());
    if (!body) return toast('Some details are missing. We marked them for you.', 'danger');
    if (!user) return setDialog('login');
    setBusy(true);
    try {
      const sent = [...files];
      for (const [i, attached] of sent.entries()) sent[i] = attached.id ? attached : { ...attached, id: (await upload(attached.file)).id };
      setFiles(sent);
      const order = await api<{ id: string; code: string }>('/orders', { method: 'POST', body: { ...body, attachmentIds: sent.map((f) => f.id) }, key: key.current });
      localStorage.removeItem(STORE);
      toast(`Request #${order.code} is sent.`);
      router.push(`/orders/${order.id}`);
    } catch (error) {
      setBusy(false);
      const problem = error instanceof ApiError ? error : new ApiError(0, 'UNKNOWN', 'Something went wrong. Your draft is still saved.');
      if (problem.status >= 400 && problem.status < 500) key.current = newKey();
      if (!form.fail(problem)) toast(problem.message, 'danger');
    }
  };
  const signedIn = (user: Me) => { setDialog(null); void submit(user); };
  const min = ready ? localInput(1) : undefined;

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div><h1 className="text-2xl font-bold sm:text-3xl">Request a Custom Pastry Order</h1><p className="mt-1 text-sm text-muted">Describe your ideal pastry or event assortment. No account required until you submit.</p></div>
        <p aria-live="polite" className="flex min-h-6 items-center gap-1.5 text-xs font-semibold text-muted">{saved && <><Icon name="bookmark_added" className="size-4" />Draft saved automatically</>}</p>
      </div>
      <div className="grid items-start gap-8 lg:grid-cols-[1fr_384px]">
        <form noValidate className="flex flex-col gap-6" onSubmit={(event) => { event.preventDefault(); void submit(me); }}>
          {preferred && <p className="flex items-center gap-3 rounded-card bg-tonal py-2 pr-2 pl-5 text-sm"><Icon name="storefront" className="text-primary" /><span className="flex-1">We ask <b>{preferred.name}</b> first. If they cannot make everything, we add other trusted bakeries.</span><IconButton name="close" label="Match any bakery instead" onClick={() => setPreferred(null)} /></p>}
          <Card className="p-5 sm:p-6">
            <h2 className="mb-4 text-xl font-bold">1. Item, Quantity & Size</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input {...field('item')} label="Requested Item" placeholder="Pistachio & Rosewater Celebration Cupcakes" maxLength={120} wrapperClass="sm:col-span-2" />
              <div className="grid grid-cols-[1fr_112px] gap-3"><Input {...field('quantity')} label="Quantity" type="number" inputMode="numeric" min={1} placeholder="500" /><Select {...field('unit')} label="Unit" options={UNITS} /></div>
              <Input {...field('guests')} label="Guests (optional)" type="number" inputMode="numeric" min={1} placeholder="250" />
              <Select {...field('categoryId')} label="Type of Pastry" placeholder="Detect it for me" options={categories.map((c) => [c.id, c.name])} />
              <Input {...field('sizeWeight')} label="Size / Weight" placeholder="Standard cupcake size (65g each)" />
            </div>
          </Card>
          <Card className="p-5 sm:p-6">
            <h2 className="mb-4 text-xl font-bold">2. Flavors, Fillings & Decorations</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input {...field('flavors')} label="Flavors" placeholder="Pistachio sponge, orange blossom" />
              <Input {...field('fillings')} label="Fillings" placeholder="Roasted pistachio praline" />
              <Input {...field('colors')} label="Colors" placeholder="Warm ivory, soft pistachio green" />
              <Input {...field('decorations')} label="Decorations" placeholder="Crushed pistachios, dried rose petals" />
              <Textarea {...field('requirements')} label="Design Requirements & Dietary Needs" placeholder="Halal ingredients only. 50 pieces must be sugar-free." maxLength={1000} wrapperClass="sm:col-span-2" />
            </div>
          </Card>
          <Card className="p-5 sm:p-6">
            <h2 className="mb-4 text-xl font-bold">3. Budget, Schedule & Inspiration</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid grid-cols-2 gap-3"><Input {...field('budgetMin')} label="Budget from (DZD)" type="number" inputMode="numeric" min={0} step={500} placeholder="135000" /><Input {...field('budgetMax')} label="Up to (DZD)" type="number" inputMode="numeric" min={500} step={500} placeholder="150000" /></div>
              <Input {...field('deadlineAt')} label="Deadline / Event Date" type="datetime-local" min={min} />
              <Select {...field('fulfilment')} label="Delivery or Pickup" options={{ delivery: 'Delivery to my address', pickup: 'I pick it up' }} />
              <WilayaSelect {...field('wilayaCode')} />
              {values.fulfilment === 'delivery' && <Input {...field('address')} label="Delivery Address" autoComplete="street-address" placeholder="Rue Didouche Mourad, Hydra" wrapperClass="sm:col-span-2" />}
              <Input {...field('instructions')} label="Extra Instructions" placeholder="Pack in 25-piece boxes with burgundy ribbon." maxLength={500} wrapperClass="sm:col-span-2" />
              <div className="sm:col-span-2">
                <FilePicker multiple accept={`${IMAGE_TYPES},application/pdf`} className="gap-2 py-6" onFiles={(added) => setFiles((list) => { if (list.length + added.length > 6) toast('Add up to 6 files.', 'danger'); return [...list, ...added.map((file) => ({ file }))].slice(0, 6); })}>
                  <Icon name="cloud_upload" className="size-7 text-primary" /><b className="text-sm">Upload inspiration photos or sketch files</b><span className="text-2sm text-muted">PNG, JPG, PDF up to 10 MB each</span>
                </FilePicker>
                {files.length > 0 && <ul className="mt-3 flex flex-wrap gap-2">{files.map(({ file }, i) => (
                  <li key={`${file.name}-${i}`} className="flex max-w-full items-center gap-1 rounded-full bg-tonal pl-4 text-xs font-semibold"><span className="truncate">{file.name}</span><IconButton name="close" label={`Remove ${file.name}`} className="size-9" onClick={() => setFiles((list) => list.filter((_, index) => index !== i))} /></li>
                ))}</ul>}
              </div>
            </div>
          </Card>
          <Card className="p-5 sm:p-6">
            <h2 className="mb-4 text-xl font-bold">Order Summary</h2>
            <dl className="mb-6 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
              <Fact label="Quantity">{Number(values.quantity) ? `${formatNumber(Number(values.quantity))} ${values.unit}` : '—'}</Fact>
              <Fact label="Event Date">{values.deadlineAt ? formatDate(values.deadlineAt) : '—'}</Fact>
              <Fact label="Location">{values.fulfilment === 'pickup' ? `Pickup, ${wilayaName(Number(values.wilayaCode))}` : wilayaName(Number(values.wilayaCode))}</Fact>
              <Fact label="Budget">{Number(values.budgetMax) ? formatDzd(Number(values.budgetMax)) : '—'}</Fact>
            </dl>
            <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between"><p className="text-2sm text-muted">You pay the bakeries directly. Nothing is charged on Delica.</p><Button type="submit" size="lg" busy={busy}>Submit Order Request</Button></div>
          </Card>
        </form>
        <Assistant draft={values} onChange={(change) => Object.entries(change).forEach(([name, value]) => set(name as keyof Draft, value))} />
      </div>
      {dialog && (
        <Dialog title={dialog === 'login' ? 'Sign in to send your request' : 'Create your free account'} badge={<Badge tone="success" icon="bookmark_added">Your order is saved</Badge>} onClose={() => setDialog(null)}>
          <p className="text-sm text-muted">Your order details are safely saved. {dialog === 'login' ? 'Log in' : 'Sign up'} to receive your bakery matches.</p>
          {dialog === 'login' ? <LoginForm action="Continue & Submit Order" onDone={signedIn} /> : <SignupForm action="Create Account & Submit Order" onDone={signedIn} />}
          <button type="button" className="min-h-9 text-sm font-semibold text-primary hover:underline" onClick={() => setDialog(dialog === 'login' ? 'signup' : 'login')}>{dialog === 'login' ? 'New here? Create a free account' : 'I already have an account'}</button>
        </Dialog>
      )}
    </>
  );
}
