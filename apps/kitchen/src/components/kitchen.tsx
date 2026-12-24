'use client';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  AVAILABILITY, WILAYAS, businessSchema, portfolioSchema, priceText, productSchema, type CategoryView, type MediaView, type OwnerBusiness, type PostView, type ProductView,
} from '@delica/shared';
import { DemoNote } from '@delica/ui/auth';
import { useUser } from '@delica/ui/guard';
import { Mascot } from '@delica/ui/logo';
import { Avatar, Button, Card, Chip, Confirm, Dialog, Empty, IMAGE_TYPES, Icon, IconButton, Input, Loaded, LoadedPages, LoadingRows, Photo, Progress, Select, Textarea, UploadButton, VIDEO_TYPES, WilayaSelect } from '@delica/ui';
import { api } from '@delica/ui/api';
import { post, useGet, usePages, useSend, useSession } from '@delica/ui/data';
import { useForm } from '@delica/ui/form';
import { toast } from '@delica/ui/toast';
import { cn } from '@delica/ui/utils';
import { HelpProvider } from './help';
import { useTextSize } from './shell';
import { PageHead } from './ui';

const KITCHEN = '/baker/business';
const useCategories = () => useGet<CategoryView[]>('/categories');
const formOf = (b: OwnerBusiness) => ({
  name: b.name, about: b.about, area: b.area, wilayaCode: String(b.wilayaCode), categoryIds: b.categoryIds, weeklyCapacity: String(b.weeklyCapacity), minOrder: String(b.minOrder),
  leadDaysMin: String(b.leadDaysMin), leadDaysMax: String(b.leadDaysMax), availability: b.availability as string, deliveryInfo: b.deliveryInfo, deliveryWilayas: b.deliveryWilayas, registrationNo: b.registrationNo ?? '',
});
type Values = ReturnType<typeof formOf>;

function Specialities({ value, onChange, categories, error }: { value: string[]; onChange: (ids: string[]) => void; categories: CategoryView[]; error?: string }) {
  const [open, setOpen] = useState(() => categories.filter((c) => [c, ...c.children].some(({ id }) => value.includes(id))).map((c) => c.id));
  const toggleGroup = (group: CategoryView) => {
    const on = open.includes(group.id);
    setOpen(on ? open.filter((id) => id !== group.id) : [...open, group.id]);
    if (on) onChange(value.filter((id) => id !== group.id && !group.children.some((child) => child.id === id)));
    else if (!group.children.length) onChange([...value, group.id]);
  };
  const options = categories.filter((c) => open.includes(c.id)).flatMap((c) => c.children);
  return (
    <div className="flex flex-col gap-2">
      {categories.map((group) => {
        const on = open.includes(group.id);
        return <button key={group.id} type="button" aria-pressed={on} onClick={() => toggleGroup(group)} className={cn('flex min-h-14 items-center justify-between gap-3 rounded-control border border-line px-4 text-left text-base', on && 'border-2 border-primary bg-tonal-soft')}>{group.name}<Icon name={on ? 'check_circle_fill' : 'radio_button_unchecked'} className="size-6 text-primary" /></button>;
      })}
      {options.length > 0 && <><p className="mt-2 border-t border-line pt-3 text-2sm text-muted">Now choose exactly what you make:</p><div className="flex flex-wrap gap-2">{options.map((option) => { const on = value.includes(option.id); return <Chip key={option.id} active={on} className={cn('min-h-11 px-4 text-2sm', !on && 'border-transparent bg-tonal')} onClick={() => onChange(on ? value.filter((id) => id !== option.id) : [...value, option.id])}>{on && <Icon name="check" className="size-4" />}{option.name}</Chip>; })}</div></>}
      {error && <p className="text-xs font-medium text-red" role="alert">{error}</p>}
    </div>
  );
}
type Form = { values: Values; errors: Record<string, string>; set: <K extends keyof Values & string>(name: K, value: Values[K]) => void; field: <K extends keyof Values & string>(name: K) => { name: K; value: string; error?: string; onChange: (event: { target: { value: string } }) => void } };
const Capacity = ({ form }: { form: Form }) => (
  <div className="grid grid-cols-2 gap-3">
    <Input {...form.field('weeklyCapacity')} label="Pieces per Week" type="number" inputMode="numeric" min={1} /><Input {...form.field('minOrder')} label="Smallest Order" type="number" inputMode="numeric" min={1} />
    <Input {...form.field('leadDaysMin')} label="Shortest Notice (days)" type="number" inputMode="numeric" min={0} /><Input {...form.field('leadDaysMax')} label="Longest Notice (days)" type="number" inputMode="numeric" min={0} />
  </div>
);
const Location = ({ form }: { form: Form }) => {
  const { deliveryWilayas } = form.values;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2"><Input {...form.field('area')} label="Kitchen Area" placeholder="Hydra" /><WilayaSelect {...form.field('wilayaCode')} /></div>
      <div className="flex flex-col gap-2"><Select label="I Deliver To" placeholder="Add a wilaya" value="" options={WILAYAS.filter((w) => !deliveryWilayas.includes(w.code)).map((w) => [String(w.code), w.name])} onChange={(event) => { const code = Number(event.target.value); if (code) form.set('deliveryWilayas', [...deliveryWilayas, code]); }} />
        <div className="flex flex-wrap gap-2">{deliveryWilayas.map((code) => { const name = WILAYAS[code - 1]?.name; return <span key={code} className="flex items-center rounded-full bg-tonal pl-4 text-2sm font-semibold">{name}<IconButton name="close" label={`Remove ${name}`} onClick={() => form.set('deliveryWilayas', deliveryWilayas.filter((c) => c !== code))} /></span>; })}</div></div>
      <Input {...form.field('deliveryInfo')} label="Delivery Info" placeholder="Algiers Center, Hydra, Kouba (500 DZD)" />
    </div>
  );
};

/* ---------- Set up ---------- */
const STEPS = [
  { title: 'Set Up Your Kitchen', next: 'Next: Capacity & Schedule', fields: ['name', 'categoryIds'], explain: 'Kteb smiyet el kouzina ta3k, w khtar wach tdiri: gâteaux, 7alwiyat, croissants. Men b3d dirri Next.' },
  { title: 'Capacity & Schedule', next: 'Next: Documents', fields: ['weeklyCapacity', 'minOrder', 'leadDaysMin', 'leadDaysMax', 'area', 'wilayaCode', 'deliveryWilayas', 'deliveryInfo'], explain: 'Goulina ch7al men haba teqedri twajdi fi semaine, w ch7al men nhar khassek 9bel el commande. W win tsellmi.' },
  { title: 'Documents & Photo', next: 'Send for Approval', fields: ['registrationNo', 'about'], explain: 'Zidi numéro ta3 registre de commerce, w tsawret el warqa. Zidi tsawret el kouzina ta3k. L équipe tchouf w tjawbek.' },
] as const;

function Wizard({ business, categories }: { business: OwnerBusiness; categories: CategoryView[] }) {
  const me = useUser();
  const session = useSession();
  const client = useQueryClient();
  const [step, setStep] = useState(Math.min(business.onboardingStep, 3) - 1);
  const form = useForm(businessSchema, { ...formOf(business), documentId: '', avatarId: '', coverId: '' });
  const [files, setFiles] = useState<Record<'documentId' | 'avatarId' | 'coverId', MediaView | null>>({ documentId: null, avatarId: null, coverId: null });
  const current = STEPS[step]!;
  const save = useSend((body: object) => api<OwnerBusiness>(KITCHEN, { method: 'PATCH', body }), {
    onSuccess: (fresh) => {
      client.setQueryData([KITCHEN], fresh);
      if (step < 2) { setStep(step + 1); scrollTo({ top: 0 }); } else session.update({ ...me, business: { ...me.business!, status: fresh.status, name: fresh.name, onboardingStep: 4, statusReason: null } });
    },
    onError: (error) => { const shown = form.fail(error); if (shown && step === 2 && error.errors.some((e) => e.field === 'categoryIds')) setStep(0); return shown; },
  });
  const next = () => {
    const names: readonly string[] = current.fields;
    // Only this step is checked. A new kitchen has empty fields in the steps that come next.
    const later = Object.fromEntries(Object.keys(form.values).filter((name) => !names.includes(name)).map((name) => [name, undefined]));
    const photos = step === 2 ? { documentId: files.documentId?.id, avatarId: files.avatarId?.id, coverId: files.coverId?.id } : {};
    const checked = form.check({ ...later, ...photos });
    if (!checked) return;
    if (step === 2 && !files.documentId && !business.hasDocument) return toast('Add a photo of your register document.', 'danger');
    save.mutate({ ...Object.fromEntries(Object.entries(checked).filter(([, value]) => value !== undefined)), onboardingStep: step + 2 });
  };
  const shared = form as unknown as Form;
  return (
    <>
      <PageHead logo title={current.title} note={`Step ${step + 1} of 3`} explain={current.explain} />
      <Progress value={((step + 1) / 3) * 100} label="Setup progress" className="mb-5" />
      <form noValidate className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); next(); }}>
        {step === 0 && <>
          <Card className="flex flex-col gap-4 p-4"><h2 className="text-lg font-bold">1. Your Business Name</h2><Input {...form.field('name')} label="Business Name" placeholder="Dar El Halwa Fatima" />
            <div><p className="mb-1.5 text-2sm text-muted">Main Category (Fixed)</p><p className="flex min-h-14 items-center gap-3 rounded-control border border-line bg-tonal px-4"><Icon name="cake" className="text-primary" /><span className="flex-1">Pastry & Bakery</span><Icon name="lock" className="text-muted" /></p></div></Card>
          <Card className="p-4"><h2 className="mb-3 text-lg font-bold">2. What Do You Make?</h2><Specialities categories={categories} value={form.values.categoryIds} error={form.errors.categoryIds} onChange={(ids) => form.set('categoryIds', ids)} /></Card>
        </>}
        {step === 1 && <><Card className="p-4"><h2 className="mb-3 text-lg font-bold">3. How Much Can You Make?</h2><Capacity form={shared} /></Card><Card className="p-4"><h2 className="mb-3 text-lg font-bold">4. Where Are You?</h2><Location form={shared} /></Card></>}
        {step === 2 && <>
          <Card className="flex flex-col gap-4 p-4"><h2 className="text-lg font-bold">5. Your Register Document</h2><Input {...form.field('registrationNo')} label="Register Number" placeholder="RC-16/00-123456B" />
            <DemoNote />
            <UploadButton isPrivate accept={`${IMAGE_TYPES},application/pdf`} icon={files.documentId || business.hasDocument ? 'check_circle' : 'add_a_photo'} label={files.documentId?.name ?? (business.hasDocument ? 'Document added. Tap to replace it.' : 'Add a photo or PDF')} onUploaded={(documentId) => setFiles({ ...files, documentId })} className="min-h-24" /><p className="flex gap-2 text-2sm text-muted"><Icon name="lock" className="size-4" />Only our team can see this document.</p></Card>
          <Card className="flex flex-col gap-4 p-4"><h2 className="text-lg font-bold">6. Show Your Kitchen</h2><Textarea {...form.field('about')} label="About Your Kitchen" maxLength={1000} placeholder="Homemade Algerian sweets with pure butter and natural honey." />
            <div className="grid grid-cols-2 gap-3">{([['avatarId', 'Your photo'], ['coverId', 'Cover photo']] as const).map(([key, label]) => files[key] ? <Photo key={key} src={files[key]!.url} alt={label} className="h-24 w-full rounded-card" /> : <UploadButton key={key} label={label} className="min-h-24" onUploaded={(media) => setFiles({ ...files, [key]: media })} />)}</div></Card>
        </>}
        <Button type="submit" size="touch" iconEnd="arrow_forward" busy={save.isPending}>{current.next}</Button>
        {step > 0 && <Button variant="text" onClick={() => setStep(step - 1)}>Go back</Button>}
      </form>
    </>
  );
}
export function OnboardingPage() {
  const me = useUser();
  const router = useRouter();
  const session = useSession();
  const business = useGet<OwnerBusiness>(KITCHEN);
  const categories = useCategories();
  const [editing, setEditing] = useState(false);
  useTextSize(me);
  const { status, onboardingStep, statusReason } = me.business!;
  const waiting = status === 'pending' && onboardingStep >= 4;
  return (
    <HelpProvider signedIn>
      <main className="mx-auto max-w-[560px] px-4 pt-4 pb-28">
        {status === 'approved' || status === 'suspended' ? (
          <Empty icon="check_circle" title="Your kitchen is approved" className="card" action={<Button size="touch" onClick={() => router.replace('/')}>Open my kitchen</Button>}>You can receive orders now.</Empty>
        ) : !editing && (waiting || (status === 'rejected' && onboardingStep >= 4)) ? (
          <>
            <PageHead logo title={waiting ? 'Almost there' : 'One more thing'} note={me.business!.name} explain={waiting ? 'L équipe rahi tchouf el warqat ta3k. Ki tkoun prête, nb3atoulek notification.' : 'L équipe talbat tbeddli 7aja. Qray sebba, sal7iha w 3awdi b3ati.'} />
            <Card className="flex flex-col items-center gap-3 p-6 text-center"><Mascot mood={waiting ? 'happy' : 'dreamy'} /><h2 className="text-xl font-bold">{waiting ? 'We are checking your documents' : 'Your request needs a change'}</h2><p className="text-md text-muted">{waiting ? 'This usually takes one working day. We send you a notification, and this page opens your kitchen by itself.' : 'Correct your details and send them again.'}</p>{!waiting && statusReason && <p className="w-full rounded-control bg-warning-warm p-3 text-left text-md text-on-warning"><b>Reason:</b> {statusReason}</p>}
              <Button variant={waiting ? 'outline' : 'primary'} size="touch" className="mt-2 w-full" onClick={() => setEditing(true)}>Change my details</Button></Card>
          </>
        ) : <Loaded query={business}>{(b) => <Loaded query={categories}>{(list) => <Wizard business={editing ? { ...b, onboardingStep: 1 } : b} categories={list} />}</Loaded>}</Loaded>}
        <Button variant="text" icon="logout" className="mt-6 w-full" onClick={() => void session.end().then(() => router.replace('/login'))}>Sign out</Button>
      </main>
    </HelpProvider>
  );
}

/* ---------- Profile editor ---------- */
function ProfileForm({ business, categories }: { business: OwnerBusiness; categories: CategoryView[] }) {
  const client = useQueryClient();
  const form = useForm(businessSchema, formOf(business));
  const save = useSend((body: object) => api<OwnerBusiness>(KITCHEN, { method: 'PATCH', body }), { done: 'Your profile is saved.', refreshes: ['/businesses', 'me'], onSuccess: (fresh) => client.setQueryData([KITCHEN], fresh), onError: form.fail });
  const shared = form as unknown as Form;
  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); const body = form.check(); if (body) { const { registrationNo: _, ...rest } = body; save.mutate(rest); } }}>
      <Card className="flex flex-col gap-4 p-4">
        <div className="flex items-center gap-3"><Avatar src={business.avatarUrl} name={business.name} className="size-16" /><div><h2 className="text-lg font-bold">{business.name}</h2><p className="text-md text-muted">Pastry & Bakery • {business.area}, {business.wilaya}</p></div></div>
        <div className="grid grid-cols-2 gap-3"><UploadButton label="New photo" onUploaded={(media) => save.mutate({ avatarId: media.id })} /><UploadButton label="New cover" onUploaded={(media) => save.mutate({ coverId: media.id })} /></div>
      </Card>
      <Card className="flex flex-col gap-4 p-4"><Input {...form.field('name')} label="Business Name" /><Textarea {...form.field('about')} label="About Your Kitchen" rows={4} maxLength={1000} /></Card>
      <Card className="p-4"><h2 className="mb-3 text-lg font-bold">Specializations</h2><Specialities categories={categories} value={form.values.categoryIds} error={form.errors.categoryIds} onChange={(ids) => form.set('categoryIds', ids)} /></Card>
      <Card className="flex flex-col gap-4 p-4"><h2 className="text-lg font-bold">Capacity & Availability</h2><Select {...form.field('availability')} label="Status" options={AVAILABILITY} className={cn('font-bold', form.values.availability === 'available' ? 'bg-success-bright' : form.values.availability === 'limited' ? 'bg-warning' : 'bg-danger')} /><Capacity form={shared} /></Card>
      <Card className="p-4"><h2 className="mb-3 text-lg font-bold">Location & Delivery</h2><Location form={shared} /></Card>
      <Button type="submit" size="touch" icon="save" busy={save.isPending}>Save Profile Changes</Button>
    </form>
  );
}
export function ProfilePage() {
  const business = useGet<OwnerBusiness>(KITCHEN);
  const categories = useCategories();
  return <><PageHead title="Business Profile" back="/more" note="What customers see" end={business.data && <a href={`${process.env.MARKETPLACE_URL}/bakeries/${business.data.slug}`} target="_blank" rel="noreferrer" className="flex min-h-12 items-center gap-1.5 rounded-full bg-tonal px-4 text-2sm font-semibold"><Icon name="open_in_new" />View</a>} /><Loaded query={business} loading={<LoadingRows className="h-48" />}>{(b) => <Loaded query={categories}>{(list) => <ProfileForm business={b} categories={list} />}</Loaded>}</Loaded></>;
}

/* ---------- Portfolio and products ---------- */
function PostDialog({ onClose }: { onClose: () => void }) {
  const categories = useCategories();
  const [media, setMedia] = useState<MediaView | null>(null);
  const form = useForm(portfolioSchema, { title: '', categoryId: '' });
  const add = useSend((body: object) => post<PostView>('/baker/portfolio', body), { done: 'Added to your portfolio.', refreshes: ['/baker/portfolio'], onSuccess: onClose, onError: form.fail });
  return (
    <Dialog title="Add to Portfolio" onClose={onClose}>
      <form noValidate className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); if (!media) return toast('Choose a photo or video first.', 'danger'); const body = form.check({ mediaId: media.id, categoryId: form.values.categoryId || null }); if (body) add.mutate(body); }}>
        {media ? <Photo src={media.url} video={media.type === 'video'} alt="Your upload" className="h-48 w-full rounded-card" /> : <div className="grid grid-cols-2 gap-3"><UploadButton label="Add Photo" onUploaded={setMedia} className="min-h-24" /><UploadButton label="Add Video" icon="videocam" accept={VIDEO_TYPES} onUploaded={setMedia} className="min-h-24" /></div>}
        <Input {...form.field('title')} label="Name" placeholder="Pistachio Baklawa" maxLength={80} />
        <Select {...form.field('categoryId')} label="Type (optional)" placeholder="Choose" options={(categories.data ?? []).flatMap((c) => c.children.map((child) => [child.id, child.name]))} />
        <Button type="submit" size="touch" busy={add.isPending}>Add to Portfolio</Button>
      </form>
    </Dialog>
  );
}
const UNIT_NAMES = { piece: 'per piece', kg: 'per kg', from: 'starting price' };
function ProductDialog({ product, onClose }: { product: ProductView | null; onClose: () => void }) {
  const [image, setImage] = useState<MediaView | null>(null);
  const form = useForm(productSchema, { name: product?.name ?? '', description: product?.description ?? '', price: product ? String(product.price) : '', unit: product?.unit ?? ('piece' as string), minQuantity: String(product?.minQuantity ?? 1) });
  const save = useSend((body: object) => api<ProductView>(`/baker/products${product ? `/${product.id}` : ''}`, { method: product ? 'PATCH' : 'POST', body }), { done: 'Saved.', refreshes: [KITCHEN], onSuccess: onClose, onError: form.fail });
  return (
    <Dialog title={product ? 'Edit product' : 'Add a product'} onClose={onClose}>
      <form noValidate className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); const body = form.check(image ? { imageId: image.id } : undefined); if (body) save.mutate(body); }}>
        <Input {...form.field('name')} label="Name" maxLength={80} /><Input {...form.field('description')} label="Short description" maxLength={200} />
        <div className="grid grid-cols-2 gap-3"><Input {...form.field('price')} label="Price (DZD)" type="number" inputMode="numeric" min={1} /><Select {...form.field('unit')} label="Price is" options={UNIT_NAMES} /></div>
        <Input {...form.field('minQuantity')} label="Smallest quantity" type="number" inputMode="numeric" min={1} />
        {(image ?? product?.imageUrl) && <Photo src={image?.url ?? product?.imageUrl} alt="" className="h-36 w-full rounded-card" />}<UploadButton label={image || product?.imageUrl ? 'Change photo' : 'Add photo'} onUploaded={setImage} />
        <Button type="submit" size="touch" busy={save.isPending}>Save product</Button>
      </form>
    </Dialog>
  );
}
type Removing = { path: string; name: string };
export function PortfolioPage() {
  const [products, setProducts] = useState(false);
  const [dialog, setDialog] = useState<'post' | 'product' | ProductView | null>(null);
  const [removing, setRemoving] = useState<Removing | null>(null);
  const posts = usePages<PostView>('/baker/portfolio');
  const business = useGet<OwnerBusiness>(KITCHEN);
  const remove = useSend((path: string) => api(path, { method: 'DELETE' }), { done: 'Removed.', refreshes: ['/baker/portfolio', KITCHEN], onSuccess: () => setRemoving(null) });
  return (
    <>
      <PageHead title="My Portfolio" note={products ? 'Your products and prices.' : 'Permanent photos & videos customers see.'} />
      <div className="mb-4 flex gap-2"><Chip active={!products} className="min-h-11 px-5" onClick={() => setProducts(false)}>Photos & Videos</Chip><Chip active={products} className="min-h-11 px-5" onClick={() => setProducts(true)}>Products & Prices</Chip></div>
      <Button size="touch" icon="add_circle" className="mb-4 w-full" onClick={() => setDialog(products ? 'product' : 'post')}>{products ? 'Add a Product' : 'Add Post to Portfolio'}</Button>
      {products ? (
        <Loaded query={business}>
          {({ products: rows }) => rows.length ? <ul className="flex flex-col gap-3">{rows.map((product) => <li key={product.id} className="card flex items-center gap-3 p-3"><Photo src={product.imageUrl} alt="" className="size-16 shrink-0 rounded-control" /><div className="min-w-0 flex-1"><h2 className="font-bold">{product.name}</h2><p className="text-md font-semibold text-primary">{priceText(product)}</p></div><IconButton name="edit" label={`Edit ${product.name}`} onClick={() => setDialog(product)} /><IconButton name="delete" label={`Remove ${product.name}`} className="text-red" onClick={() => setRemoving({ path: `/baker/products/${product.id}`, name: product.name })} /></li>)}</ul>
            : <Empty title="No products yet" className="card">Show customers what you make and what it costs.</Empty>}
        </Loaded>
      ) : (
        <LoadedPages query={posts} loading={<LoadingRows className="h-48" />} empty={<Empty icon="photo_library" title="No photos yet" className="card">Bakeries with photos receive more orders.</Empty>}>
          {(rows) => <ul className="grid grid-cols-2 gap-3 lg:grid-cols-3">{rows.map((item) => <li key={item.id} className="card relative overflow-hidden"><Photo src={item.mediaUrl} video={item.mediaType === 'video'} alt={item.title} className="h-36 w-full" /><IconButton name="delete" label={`Remove ${item.title}`} onClick={() => setRemoving({ path: `/baker/portfolio/${item.id}`, name: item.title })} className="absolute top-2 right-2 bg-surface text-red" /><div className="p-3"><h2 className="font-semibold">{item.title}</h2><p className="text-xs text-muted">{item.category}</p></div></li>)}</ul>}
        </LoadedPages>
      )}
      {dialog === 'post' ? <PostDialog onClose={() => setDialog(null)} /> : dialog && <ProductDialog product={dialog === 'product' ? null : dialog} onClose={() => setDialog(null)} />}
      {removing && <Confirm title={`Remove “${removing.name}”?`} action="Remove" danger busy={remove.isPending} onConfirm={() => remove.mutate(removing.path)} onClose={() => setRemoving(null)}>Customers no longer see it. You cannot undo this.</Confirm>}
    </>
  );
}
