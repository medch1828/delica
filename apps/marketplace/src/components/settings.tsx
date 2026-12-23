'use client';
import { updateMeSchema, type Me } from '@delica/shared';
import { useUser } from '@delica/ui/guard';
import { Button, Card, Input, Switch, WilayaSelect } from '@delica/ui';
import { api } from '@delica/ui/api';
import { useSend, useSession } from '@delica/ui/data';
import { useForm } from '@delica/ui/form';
import { PasswordForm } from '@delica/ui/password-form';
import { PageTitle } from './page';

export function SettingsPage() {
  const me = useUser();
  const session = useSession();
  const form = useForm(updateMeSchema, { fullName: me.fullName, email: me.email ?? '', phone: me.phone ?? '', wilayaCode: String(me.wilayaCode ?? 16), address: me.address ?? '' });
  const save = useSend((body: object) => api<Me>('/me', { method: 'PATCH', body }), { done: 'Saved.', onSuccess: session.update, onError: form.fail });
  return (
    <>
      <PageTitle title="Account Settings">Your details are used for deliveries and to reach you about an order.</PageTitle>
      <div className="grid items-start gap-6 xl:grid-cols-[1fr_360px]">
        <Card className="p-6">
          <form noValidate className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); const body = form.check({ phone: form.values.phone || null }); if (body) save.mutate(body); }}>
            <Input {...form.field('fullName')} label="Full Name" autoComplete="name" wrapperClass="sm:col-span-2" />
            <Input {...form.field('email')} label="Email" type="email" autoComplete="email" />
            <Input {...form.field('phone')} label="Phone" type="tel" autoComplete="tel" />
            <WilayaSelect {...form.field('wilayaCode')} />
            <Input {...form.field('address')} label="Usual delivery address" autoComplete="street-address" />
            <Button type="submit" busy={save.isPending} className="justify-self-start">Save changes</Button>
          </form>
        </Card>
        <div className="flex flex-col gap-6">
          <Card className="flex items-center justify-between gap-4 p-6"><div><h2 className="font-bold">News from Delica</h2><p className="text-sm text-muted">Announcements in your notifications. Order updates always arrive.</p></div><Switch label="News from Delica" checked={me.settings.announcements} onChange={(announcements) => save.mutate({ settings: { announcements } })} /></Card>
          <Card className="p-6"><h2 className="mb-4 font-bold">Password</h2><PasswordForm /></Card>
        </div>
      </div>
    </>
  );
}
