'use client';
import Link from 'next/link';
import { useState } from 'react';
import {
  codeSchema, forgotSchema, loginSchema, normalizePhone, passwordSchema, pinSchema, registerCustomerSchema, registerOwnerSchema, resetSchema, type LoginResult, type Me,
} from '@delica/shared';
import { post } from './data';
import { useSend, useSession } from './data';
import { useForm } from './form';
import { toast } from './toast';
import { Button, Input, WilayaSelect } from './ui';

export type Area = 'customer' | 'baker' | 'admin';
const buttonSize = (area: Area) => (area === 'baker' ? 'touch' : 'lg');
const isDemo = process.env.DEMO_MODE === 'true';
const SAMPLE: Record<Area, [name: string, secret: string]> = {
  customer: ['amira@delica.test', 'Delica2026!'], baker: ['0550 00 00 01', '2580'], admin: ['admin@delica.test', 'Delica2026!'],
};
/** In a public demo everyone can open the admin console, so people must know that before they type. */
export function DemoNote({ onUse }: { onUse?: () => void }) {
  if (!isDemo) return null;
  return (
    <div className="flex flex-col items-start gap-2 rounded-field bg-warning px-3 py-2 text-xs text-on-warning">
      <p><b>This is a public demo.</b> Everyone can see what you enter here, so do not use real names, phone numbers, passwords or documents.</p>
      {onUse && <button type="button" onClick={onUse} className="min-h-9 font-semibold underline underline-offset-4">Fill in the sample account</button>}
    </div>
  );
}

/** Shown only when no email or SMS is sent: in development, and to admins in a demo. */
const DevCode = ({ code }: { code?: string }) => code ? <p className="rounded-field bg-warning px-3 py-2 text-xs text-on-warning">{isDemo ? 'No email is sent in this demo. Your code is' : 'Development only, your code is'} <b className="font-mono">{code}</b></p> : null;

export function LoginForm({ area = 'customer', action, onDone }: { area?: Area; action: string; onDone: (me: Me) => void }) {
  const session = useSession();
  const form = useForm(loginSchema, { identifier: '', password: '' });
  const [challenge, setChallenge] = useState<{ challengeId: string; devCode?: string } | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const finish = (me: Me) => { session.start(me); onDone(me); };
  const show = (problem: { message: string }) => { setError(problem.message); return true; };
  const login = useSend((body: object) => post<LoginResult>('/auth/login', body), { onSuccess: (result) => (result.mfa ? setChallenge(result) : finish(result.user)), onError: show });
  const verify = useSend((body: object) => post<Me>('/auth/login/verify', body), { onSuccess: finish, onError: show });

  if (challenge) {
    return (
      <form noValidate className="flex flex-col gap-4" onSubmit={(event) => {
        event.preventDefault();
        const checked = codeSchema.safeParse(code);
        if (checked.success) verify.mutate({ challengeId: challenge.challengeId, code: checked.data });
        else setError(checked.error.issues[0]!.message);
      }}>
        <p className="text-sm text-muted">{isDemo && challenge.devCode ? 'Enter the 6-digit code. It works for 10 minutes.' : 'We sent a 6-digit code to your email. It works for 10 minutes.'}</p>
        <DevCode code={challenge.devCode} />
        <Input label="Sign-in code" value={code} error={error} inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus className="font-mono text-lg tracking-[0.3em]" onChange={(event) => { setCode(event.target.value); setError(undefined); }} />
        <Button type="submit" size={buttonSize(area)} busy={verify.isPending}>Confirm</Button>
        <Button variant="text" onClick={() => { setChallenge(null); setCode(''); setError(undefined); }}>Start again</Button>
      </form>
    );
  }
  const baker = area === 'baker';
  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={(event) => {
      event.preventDefault();
      setError(undefined);
      const body = form.check();
      if (body) login.mutate(body);
    }}>
      <DemoNote onUse={() => { form.set('identifier', SAMPLE[area][0]); form.set('password', SAMPLE[area][1]); }} />
      {baker
        ? <Input {...form.field('identifier')} label="Phone Number" type="tel" icon="call" autoComplete="tel" placeholder="0550 12 34 56" />
        : <Input {...form.field('identifier')} label={area === 'admin' ? 'Work Email' : 'Email or Phone'} type={area === 'admin' ? 'email' : 'text'} autoComplete="username" autoCapitalize="none" placeholder="name@example.dz" />}
      <Input {...form.field('password')} label={baker ? 'Secret PIN or Password' : 'Password'} type="password" icon={baker ? 'lock' : undefined} inputMode={baker ? 'numeric' : undefined} autoComplete="current-password" />
      {error && <p role="alert" className="rounded-field bg-danger px-3 py-2 text-sm font-medium text-on-danger">{error}</p>}
      <Link href={baker ? '/forgot-pin' : '/forgot-password'} className="self-end py-1 text-xs font-semibold text-primary hover:underline">{baker ? 'Forgot PIN? Send SMS code' : 'Forgot password?'}</Link>
      <Button type="submit" size={buttonSize(area)} icon={baker ? 'login' : undefined} busy={login.isPending}>{action}</Button>
    </form>
  );
}

export function SignupForm({ action, onDone }: { action: string; onDone: (me: Me) => void }) {
  const session = useSession();
  const form = useForm(registerCustomerSchema, { role: 'customer' as const, fullName: '', email: '', phone: '', wilayaCode: '16', password: '' });
  const signup = useSend((body: object) => post<Me>('/auth/register', body), { onSuccess: (me) => { session.start(me); onDone(me); }, onError: form.fail });
  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); const body = form.check(); if (body) signup.mutate(body); }}>
      <DemoNote />
      <Input {...form.field('fullName')} label="Full Name" autoComplete="name" />
      <Input {...form.field('email')} label="Email" type="email" autoComplete="email" placeholder="name@example.dz" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input {...form.field('phone')} label="Phone (optional)" type="tel" autoComplete="tel" placeholder="0550 12 34 56" />
        <WilayaSelect {...form.field('wilayaCode')} />
      </div>
      <Input {...form.field('password')} label="Password" type="password" autoComplete="new-password" hint="At least 8 characters" />
      <Button type="submit" size="lg" busy={signup.isPending}>{action}</Button>
    </form>
  );
}

export function BakerSignupForm({ onDone }: { onDone: (me: Me) => void }) {
  const session = useSession();
  const form = useForm(registerOwnerSchema, { role: 'owner' as const, fullName: '', phone: '', wilayaCode: '16', password: '' });
  const signup = useSend((body: object) => post<Me>('/auth/register', body), { onSuccess: (me) => { session.start(me); onDone(me); }, onError: form.fail });
  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); const body = form.check(); if (body) signup.mutate(body); }}>
      <DemoNote />
      <Input {...form.field('fullName')} label="Your Full Name" autoComplete="name" placeholder="e.g. Fatima Zohra Benali" />
      <Input {...form.field('phone')} label="Phone Number (Algeria)" type="tel" icon="call" autoComplete="tel" placeholder="0550 12 34 56" />
      <WilayaSelect {...form.field('wilayaCode')} />
      <Input {...form.field('password')} label="Choose a 4-Digit PIN" type="password" icon="lock" inputMode="numeric" maxLength={4} autoComplete="new-password" placeholder="4 numbers you remember" />
      <Button type="submit" size="touch" iconEnd="arrow_forward" busy={signup.isPending}>Create Account & Continue</Button>
    </form>
  );
}

export function ForgotForm({ area = 'customer', onDone }: { area?: Area; onDone: () => void }) {
  const baker = area === 'baker';
  const [sent, setSent] = useState<{ devCode?: string } | null>(null);
  const form = useForm(sent ? resetSchema : forgotSchema, { identifier: '', code: '', password: '' });
  const send = useSend((body: object) => post<{ devCode?: string }>('/auth/password/forgot', body), { onSuccess: setSent, onError: form.fail });
  const reset = useSend((body: object) => post('/auth/password/reset', body), { onSuccess: () => { toast(baker ? 'Your PIN is changed. Sign in with the new one.' : 'Your password is changed. Log in with the new one.'); onDone(); }, onError: form.fail });
  const [problem, setProblem] = useState<string>();
  const submit = () => {
    if (!sent) {
      const body = form.check();
      if (body) send.mutate(body);
      return;
    }
    const body = form.check();
    const secret = (baker ? pinSchema : passwordSchema).safeParse(form.values.password);
    setProblem(secret.success ? undefined : secret.error.issues[0]!.message);
    if (body && secret.success) reset.mutate(body);
  };
  const isPhone = Boolean(normalizePhone(form.values.identifier));
  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); submit(); }}>
      {sent ? (
        <>
          <p className="text-sm text-muted">If this account exists, a 6-digit code is on its way by {isPhone ? 'SMS' : 'email'}. It works for 10 minutes.</p>
          <DevCode code={sent.devCode} />
          <Input {...form.field('code')} label="Code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="font-mono text-lg tracking-[0.3em]" />
          <Input {...form.field('password')} error={problem ?? form.errors.password} label={baker ? 'New 4-digit PIN' : 'New password'} type="password" inputMode={baker ? 'numeric' : undefined} maxLength={baker ? 4 : undefined} autoComplete="new-password" />
          <Button type="submit" size={buttonSize(area)} busy={reset.isPending}>{baker ? 'Save new PIN' : 'Save new password'}</Button>
          <Button variant="text" busy={send.isPending} onClick={() => send.mutate({ identifier: form.values.identifier })}>Send another code</Button>
        </>
      ) : (
        <>
          <Input {...form.field('identifier')} label={baker ? 'Phone Number' : area === 'admin' ? 'Work Email' : 'Email or Phone'} type={baker ? 'tel' : 'text'} icon={baker ? 'call' : undefined} autoComplete="username" autoFocus />
          <Button type="submit" size={buttonSize(area)} busy={send.isPending}>Send code</Button>
        </>
      )}
    </form>
  );
}
