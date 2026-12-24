'use client';
import { useState, type ReactNode } from 'react';
import type { MediaView } from '@delica/shared';
import { ApiError, upload } from '../api';
import { toast } from '../toast';
import { cn } from '../utils';
import { Icon, type IconName } from './icon';

const MB = 1024 * 1024;
export const IMAGE_TYPES = 'image/jpeg,image/png,image/webp,image/avif,image/heic';
export const VIDEO_TYPES = 'video/mp4,video/webm,video/quicktime';
/** Photos are made smaller before they are sent, so the limit of the host does not matter for them. */
const limitOf = (type: string) => (type.startsWith('image/') ? 10 : Math.min(type.startsWith('video/') ? 50 : 10, Number(process.env.MAX_UPLOAD_MB) || 50));
/** Catches the common mistakes before sending. The API checks the real content again. */
export function fileProblem(file: File, accept: string) {
  if (file.type && !accept.split(',').includes(file.type)) return `${file.name}: this type of file cannot be used here.`;
  if (file.size > limitOf(file.type) * MB) return `${file.name} is too large. Use up to ${limitOf(file.type)} MB.`;
  return null;
}

/** A label that opens the file picker (or the camera on a phone). */
export function FilePicker({ accept, multiple, onFiles, children, className, disabled, invalid }: { accept: string; multiple?: boolean; onFiles: (files: File[]) => void; children: ReactNode; className?: string; disabled?: boolean; invalid?: boolean }) {
  const [over, setOver] = useState(false);
  const choose = (list: FileList | null) => {
    const files = [...(list ?? [])].filter((file) => {
      const problem = fileProblem(file, accept);
      if (problem) toast(problem, 'danger');
      return !problem;
    });
    if (files.length && !disabled) onFiles(multiple ? files : files.slice(0, 1));
  };
  return (
    <label
      onDragOver={(event) => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(event) => { event.preventDefault(); setOver(false); choose(event.dataTransfer.files); }}
      className={cn('flex cursor-pointer flex-col items-center justify-center gap-1 rounded-control border-2 border-dashed border-line p-4 text-center transition-colors hover:bg-tonal-soft has-focus-visible:outline-2 has-focus-visible:outline-primary', over && 'bg-tonal', disabled && 'cursor-progress opacity-60', invalid && 'border-red', className)}
    >
      <input type="file" className="sr-only" accept={accept} multiple={multiple} disabled={disabled} aria-invalid={invalid || undefined} onChange={(event) => { choose(event.target.files); event.target.value = ''; }} />
      {children}
    </label>
  );
}

/** Sends the file as soon as it is chosen, then hands back the stored file. */
export function UploadButton({ accept = IMAGE_TYPES, isPrivate, icon = 'add_a_photo', label, onUploaded, className, invalid }: { accept?: string; isPrivate?: boolean; icon?: IconName; label: string; onUploaded: (media: MediaView) => void; className?: string; invalid?: boolean }) {
  const [busy, setBusy] = useState(false);
  const start = async ([file]: File[]) => {
    setBusy(true);
    try {
      onUploaded(await upload(file!, isPrivate));
    } catch (error) {
      toast(error instanceof ApiError ? error.message : 'The upload failed. Try again.', 'danger');
    } finally {
      setBusy(false);
    }
  };
  return (
    <FilePicker accept={accept} disabled={busy} invalid={invalid} onFiles={(files) => void start(files)} className={className}>
      <Icon name={busy ? 'autorenew' : icon} className={cn('size-6 text-primary', busy && 'animate-spin')} />
      <span className="text-2sm font-semibold">{busy ? 'Uploading…' : label}</span>
    </FilePicker>
  );
}
