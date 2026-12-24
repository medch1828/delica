import type { MediaView, Problem } from '@delica/shared';
import { shrinkPhoto } from './photo';

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly errors: NonNullable<Problem['errors']> = []) {
    super(message);
  }
}

interface Options { method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'; body?: unknown; key?: string; signal?: AbortSignal }

async function send(path: string, { method = 'GET', body, key, signal }: Options) {
  const isForm = body instanceof FormData;
  try {
    return await fetch(`/api/v1${path}`, {
      method, signal, credentials: 'same-origin',
      headers: { ...(body !== undefined && !isForm && { 'content-type': 'application/json' }), ...(key && { 'idempotency-key': key }) },
      body: isForm ? body : body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(0, 'OFFLINE', 'No connection. Check your internet and try again.');
  }
}

async function read<T>(response: Response): Promise<T> {
  const text = await response.text();
  let data: unknown = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* Not JSON: handled below */ }
  if (response.ok) return data as T;
  const problem = data as Partial<Problem> | null;
  if (response.status === 413 && !problem?.detail) throw new ApiError(413, 'FILE_TOO_LARGE', 'This file is too large.');
  throw new ApiError(response.status, problem?.code ?? 'UNAVAILABLE', problem?.detail ?? 'Delica is not answering right now. Please try again in a moment.', problem?.errors);
}

/** Remembers that someone signed in here, so visitors never trigger a pointless refresh. */
const HINT = 'delica:signed-in';
const storage = () => (typeof window === 'undefined' ? null : window.localStorage);
export const setSignedIn = (value: boolean) => (value ? storage()?.setItem(HINT, '1') : storage()?.removeItem(HINT));

let refreshing: Promise<boolean> | null = null;
/** Sign-in lasts ten minutes at a time. This renews it once, even when many requests need it together. */
export function renew() {
  refreshing ??= send('/auth/refresh', { method: 'POST', body: {} })
    .then((response) => {
      if (response.status === 401) setSignedIn(false);
      return response.ok;
    }, () => false)
    .finally(() => { refreshing = null; });
  return refreshing;
}

export async function api<T>(path: string, options: Options = {}): Promise<T> {
  let response = await send(path, options);
  if (response.status === 401 && !path.startsWith('/auth/') && storage()?.getItem(HINT) && (await renew())) response = await send(path, options);
  return read<T>(response);
}

export async function fetchMe<T>(): Promise<T | null> {
  const me = await api<T | null>('/auth/me');
  if (me || !storage()?.getItem(HINT)) return me;
  return (await renew()) ? api<T | null>('/auth/me') : null;
}

export async function upload(file: File, isPrivate = false) {
  const body = new FormData();
  body.append('file', await shrinkPhoto(file), file.name);
  return api<MediaView>(`/uploads?private=${isPrivate}`, { method: 'POST', body });
}

export const newKey = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
export const query = (values: Record<string, string | number | boolean | null | undefined>) => {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(values)) if (value !== undefined && value !== null && value !== '' && value !== false) params.set(name, String(value));
  const text = params.toString();
  return text && `?${text}`;
};
