import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

const merge = extendTailwindMerge({ extend: { classGroups: { 'font-size': [{ text: ['2sm', 'md', 'hero'] }], rounded: [{ rounded: ['field', 'control', 'card', 'panel'] }] } } });
export const cn = (...values: ClassValue[]) => merge(clsx(values));

export const firstName = (name: string) => name.trim().split(/\s+/)[0]!;
/** Only addresses on this website are allowed after signing in. */
export const safeNext = (next: string | null | undefined, fallback: string) => (next && /^\/(?![/\\])/.test(next) ? next : fallback);
