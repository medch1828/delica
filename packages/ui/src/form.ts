'use client';
import { useState } from 'react';
import type { z } from 'zod';
import { type ApiError } from './api';

/** Checks a form with the same schema as the API, and shows the API's own field errors in the same place. */
export function useForm<S extends z.ZodType, V extends object>(schema: S, initial: V) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const show = (issues: { field: string; message: string }[]) => {
    setErrors(Object.fromEntries(issues.toReversed().map((issue) => [issue.field.split('.')[0]!, issue.message])));
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
  };
  const set = <K extends keyof V & string>(name: K, value: V[K]) => {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors(({ [name]: _removed, ...rest }) => rest);
  };
  return {
    values, errors, set, setValues,
    /** Everything a text field needs. */
    field: <K extends keyof V & string>(name: K) => ({
      name, value: (values[name] ?? '') as string, error: errors[name],
      onChange: (event: { target: { value: string } }) => set(name, event.target.value as V[K]),
    }),
    /** Returns the checked values, or null after showing what is wrong. */
    check: (override?: object): z.output<S> | null => {
      const result = schema.safeParse({ ...values, ...override });
      if (result.success) return result.data;
      show(result.error.issues.map((issue) => ({ field: issue.path.join('.') || 'form', message: issue.message })));
      return null;
    },
    fail: (error: ApiError) => {
      const known = error.errors.filter((issue) => issue.field.split('.')[0]! in values);
      if (known.length) show(known);
      return known.length > 0;
    },
    reset: (next: V) => { setValues(next); setErrors({}); },
  };
}
