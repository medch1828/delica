'use client';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { reasonSchema } from '@delica/shared';
import type { ApiError } from '../api';
import { cn } from '../utils';
import { Button, IconButton } from './button';
import { Textarea } from './field';

/** Built on the browser's own <dialog>: focus stays inside, Escape closes it, and focus returns afterwards. */
export function Dialog({ title, onClose, children, badge, className }: { title: string; onClose: () => void; children: ReactNode; badge?: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onClose(); }}
      onMouseDown={(event) => { if (event.target === ref.current) onClose(); }}
      className={cn('m-auto w-[calc(100%-2rem)] max-w-md animate-in rounded-panel border border-line bg-surface p-0 text-ink shadow-2xl', className)}
    >
      <div className="flex flex-col gap-4 p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col items-start gap-3">{badge}<h2 id={titleId} className="text-2xl font-bold">{title}</h2></div>
          <IconButton name="close" label="Close" onClick={onClose} className="-mt-2 -mr-2" />
        </div>
        {children}
      </div>
    </dialog>
  );
}

export const Confirm = ({ title, children, action, danger, busy, onConfirm, onClose }: { title: string; children?: ReactNode; action: string; danger?: boolean; busy?: boolean; onConfirm: () => void; onClose: () => void }) => (
  <Dialog title={title} onClose={onClose}>
    {children && <div className="text-sm text-muted">{children}</div>}
    <div className="flex flex-wrap justify-end gap-3">
      <Button variant="quiet" onClick={onClose}>Go back</Button>
      <Button variant={danger ? 'danger' : 'primary'} busy={busy} onClick={onConfirm}>{action}</Button>
    </div>
  </Dialog>
);

/** Admin actions are always explained. The reason is written to the audit log. */
export function ReasonDialog({ title, action, danger, children, onSubmit, onClose }: { title: string; action: string; danger?: boolean; children?: ReactNode; onSubmit: (reason: string) => Promise<unknown>; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const checked = reasonSchema.safeParse(reason);
    if (!checked.success) return setError(checked.error.issues[0]!.message);
    setBusy(true);
    try {
      await onSubmit(checked.data);
      onClose();
    } catch (problem) {
      setError((problem as ApiError).message);
      setBusy(false);
    }
  };
  return (
    <Dialog title={title} onClose={onClose}>
      <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        {children}
        <Textarea label="Reason (saved in the audit history)" value={reason} error={error} maxLength={500} autoFocus onChange={(event) => { setReason(event.target.value); setError(undefined); }} />
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="quiet" onClick={onClose}>Go back</Button>
          <Button type="submit" variant={danger ? 'danger' : 'primary'} busy={busy}>{action}</Button>
        </div>
      </form>
    </Dialog>
  );
}
