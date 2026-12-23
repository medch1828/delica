'use client';
import { useSyncExternalStore } from 'react';

export interface Toast { id: number; text: string; tone: 'success' | 'danger' }
let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const publish = (next: Toast[]) => {
  toasts = next;
  listeners.forEach((listener) => listener());
};
const NONE: Toast[] = [];

export function toast(text: string, tone: Toast['tone'] = 'success') {
  const id = nextId++;
  publish([...toasts.slice(-2), { id, text, tone }]);
  setTimeout(() => dismiss(id), tone === 'danger' ? 7000 : 4000);
}
export const dismiss = (id: number) => publish(toasts.filter((t) => t.id !== id));
export const useToasts = () => useSyncExternalStore(
  (listener) => { listeners.add(listener); return () => listeners.delete(listener); }, () => toasts, () => NONE,
);
