'use client';
import { useId, useState, type ComponentProps, type ReactNode } from 'react';
import { WILAYAS } from '@delica/shared';
import { cn } from '../utils';
import { Icon, type IconName } from './icon';

interface Base { label: string; error?: string; hint?: ReactNode; hideLabel?: boolean; wrapperClass?: string }
type Change = (event: { target: { value: string } }) => void;

function Wrap({ id, label, error, hint, hideLabel, wrapperClass, children }: Base & { id: string; children: ReactNode }) {
  return (
    <div className={cn('flex flex-col gap-1.5', wrapperClass)}>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'field-label'}>{label}</label>
      {children}
      {error ? <p id={`${id}-note`} className="text-xs font-medium text-red">{error}</p> : hint && <p id={`${id}-note`} className="text-xs text-muted">{hint}</p>}
    </div>
  );
}
const aria = (id: string, { error, hint }: Pick<Base, 'error' | 'hint'>) => ({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': error || hint ? `${id}-note` : undefined });

export function Input({ label, error, hint, hideLabel, wrapperClass, icon, className, onChange, ...props }: Base & { icon?: IconName; onChange?: Change } & Omit<ComponentProps<'input'>, 'onChange'>) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const secret = props.type === 'password';
  return (
    <Wrap {...{ id, label, error, hint, hideLabel, wrapperClass }}>
      <div className="relative">
        {icon && <Icon name={icon} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />}
        <input {...props} {...aria(id, { error, hint })} type={secret && visible ? 'text' : props.type} onChange={onChange} className={cn('control', icon && 'pl-11', secret && 'pr-12', className)} />
        {secret && (
          <button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? 'Hide' : 'Show'} className="absolute top-1/2 right-1 flex size-10 -translate-y-1/2 items-center justify-center rounded-full text-muted">
            <Icon name={visible ? 'visibility_off' : 'visibility'} />
          </button>
        )}
      </div>
    </Wrap>
  );
}

export function Textarea({ label, error, hint, hideLabel, wrapperClass, className, onChange, ...props }: Base & { onChange?: Change } & Omit<ComponentProps<'textarea'>, 'onChange'>) {
  const id = useId();
  return <Wrap {...{ id, label, error, hint, hideLabel, wrapperClass }}><textarea rows={3} {...props} {...aria(id, { error, hint })} onChange={onChange} className={cn('control resize-y py-2.5', className)} /></Wrap>;
}

export function Select({ label, error, hint, hideLabel, wrapperClass, className, onChange, options, placeholder, ...props }: Base & { options: Record<string, string> | string[][]; placeholder?: string; onChange?: Change } & Omit<ComponentProps<'select'>, 'onChange'>) {
  const id = useId();
  return (
    <Wrap {...{ id, label, error, hint, hideLabel, wrapperClass }}>
      <div className="relative">
        <select {...props} {...aria(id, { error, hint })} onChange={onChange} className={cn('control appearance-none pr-10', className)}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {(Array.isArray(options) ? options : Object.entries(options)).map(([value = '', text]) => <option key={value} value={value}>{text}</option>)}
        </select>
        <Icon name="keyboard_arrow_down" className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2" />
      </div>
    </Wrap>
  );
}
const WILAYA_OPTIONS = WILAYAS.map((w) => [String(w.code), `${String(w.code).padStart(2, '0')} — ${w.name}`]);
export const WilayaSelect = ({ label = 'Wilaya', placeholder = 'Choose a wilaya', ...props }: Partial<Omit<ComponentProps<typeof Select>, 'options'>>) =>
  <Select {...props} label={label} placeholder={placeholder} options={WILAYA_OPTIONS} />;

/** Round check boxes and radio buttons, as in the design. */
export function Choice({ type = 'checkbox', children, className, ...props }: { type?: 'checkbox' | 'radio'; children: ReactNode } & Omit<ComponentProps<'input'>, 'type'>) {
  return (
    <label className={cn('flex min-h-8 cursor-pointer items-center gap-2.5 text-sm', className)}>
      <input type={type} {...props} className="peer sr-only" />
      <span className="flex size-[18px] shrink-0 items-center justify-center rounded-full border border-line bg-surface text-transparent peer-checked:border-primary peer-checked:bg-primary peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary">
        {type === 'radio' ? <span className="size-2 rounded-full bg-current" /> : <Icon name="check" className="size-3.5" />}
      </span>
      <span>{children}</span>
    </label>
  );
}
export const Chip = ({ active, className, ...props }: { active?: boolean } & ComponentProps<'button'>) => (
  <button type="button" aria-pressed={active} className={cn('inline-flex min-h-8 items-center gap-1.5 rounded-full border border-line px-3 text-xs font-semibold transition-colors', active ? 'border-primary bg-primary text-white' : 'hover:bg-tonal-soft', className)} {...props} />
);
export function Switch({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange: (value: boolean) => void }) {
  return (
    <button type="button" role="switch" disabled={disabled} aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className={cn('relative h-7 w-12 shrink-0 rounded-full border border-line transition-colors disabled:opacity-60', checked ? 'bg-primary' : 'bg-surface')}>
      <span className={cn('absolute top-1 left-1 size-[18px] rounded-full transition-transform', checked ? 'translate-x-5 bg-white' : 'bg-line')} />
    </button>
  );
}
export function RatingInput({ value, onChange, error }: { value: number; onChange: (value: number) => void; error?: string }) {
  return (
    <fieldset role="radiogroup" aria-invalid={error ? true : undefined}>
      <legend className="mb-2 text-sm font-semibold">Your Rating (1–5 stars)</legend>
      <div className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((star) => (
          <label key={star} className="cursor-pointer rounded-lg p-1 has-focus-visible:outline-2 has-focus-visible:outline-primary">
            <input type="radio" name="rating" className="sr-only" checked={value === star} onChange={() => onChange(star)} aria-label={`${star} star${star > 1 ? 's' : ''}`} />
            <Icon name={star <= value ? 'star_fill' : 'star'} className="size-8 text-star" />
          </label>
        ))}
        <span className="ml-2 font-bold">{value ? `${value} / 5` : ''}</span>
      </div>
      {error && <p className="mt-1 text-xs font-medium text-red">{error}</p>}
    </fieldset>
  );
}
