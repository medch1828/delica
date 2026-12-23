'use client';
import { useState } from 'react';
import { changePasswordSchema, passwordSchema } from '@delica/shared';
import { post, useSend } from './data';
import { useForm } from './form';
import { Button, Input } from './ui';

export function PasswordForm({ check = passwordSchema, pin }: { check?: typeof passwordSchema; pin?: boolean }) {
  const form = useForm(changePasswordSchema, { current: '', next: '' });
  const [problem, setProblem] = useState<string>();
  const word = pin ? 'PIN' : 'password';
  const save = useSend((body: object) => post('/me/password', body), { done: `Your ${word} is changed. Other devices are signed out.`, onSuccess: () => form.reset({ current: '', next: '' }), onError: form.fail });
  const rest = { type: 'password', inputMode: pin ? 'numeric' : undefined } as const;
  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={(event) => {
      event.preventDefault();
      const body = form.check();
      const strong = check.safeParse(form.values.next);
      setProblem(strong.success ? undefined : strong.error.issues[0]!.message);
      if (body && strong.success) save.mutate(body);
    }}>
      <Input {...form.field('current')} {...rest} label={`Current ${word}`} autoComplete="current-password" />
      <Input {...form.field('next')} {...rest} error={problem ?? form.errors.next} label={`New ${word}`} autoComplete="new-password" hint={pin ? '4 digits' : 'At least 8 characters'} />
      <Button type="submit" variant="outline" busy={save.isPending} className="self-start">Change {word}</Button>
    </form>
  );
}
