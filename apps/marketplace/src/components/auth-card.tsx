'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ForgotForm, LoginForm, SignupForm } from '@delica/ui/auth';
import { Photo } from '@delica/ui';
import { cn, safeNext } from '@delica/ui/utils';

const COPY = {
  login: ['Welcome back', 'Track your custom pastry orders, review samples, and share Customer Moments.'],
  signup: ['Create your account', 'Request custom pastries, approve samples, and follow every order.'],
  forgot: ['Forgot your password?', 'Tell us your email or phone. We send you a code to choose a new password.'],
};
export function AuthCard({ mode }: { mode: keyof typeof COPY }) {
  const router = useRouter();
  const next = useSearchParams().get('next');
  const done = () => router.replace(safeNext(next, '/account'));
  const suffix = next ? `?next=${encodeURIComponent(next)}` : '';
  return (
    <div className="card mx-auto grid w-full max-w-4xl overflow-hidden md:grid-cols-[373px_1fr]">
      <Photo src="/seed/baklawa-tray.jpg" alt="" eager className="hidden h-full w-full md:block" />
      <div className="flex flex-col gap-5 p-6 sm:p-10">
        {mode !== 'forgot' && <nav aria-label="Account" className="grid grid-cols-2 gap-2 text-center text-sm font-semibold">
          {(['login', 'signup'] as const).map((key) => <Link key={key} href={`/${key}${suffix}`} replace aria-current={mode === key ? 'page' : undefined} className={cn('flex min-h-11 items-center justify-center rounded-field', mode === key ? 'bg-primary text-white' : 'hover:bg-tonal-soft')}>{key === 'login' ? 'Log in' : 'Sign up'}</Link>)}
        </nav>}
        <div><h1 className="text-2xl font-bold">{COPY[mode][0]}</h1><p className="text-sm text-muted">{COPY[mode][1]}</p></div>
        {mode === 'login' ? <LoginForm action="Log in to Delica" onDone={done} /> : mode === 'signup' ? <SignupForm action="Create my account" onDone={done} /> : <ForgotForm onDone={() => router.replace('/login')} />}
        <p className="text-xs text-muted">{mode === 'forgot' ? <Link href="/login" className="font-semibold text-primary hover:underline">Back to log in</Link> : <>Do you own a bakery? <a href={`${process.env.KITCHEN_URL}/${mode}`} className="font-semibold text-primary hover:underline">Open the baker app</a></>}</p>
      </div>
    </div>
  );
}
