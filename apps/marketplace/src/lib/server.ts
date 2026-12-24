import 'server-only';
import { headers } from 'next/headers';

/** Used by pages that are rendered on the server. Returns null when the item does not exist. */
export async function serverGet<T>(path: string): Promise<T | null> {
  // The API limits requests per visitor, so it has to know who is asking. Online it believes this only with the key.
  const visitor = (await headers()).get('x-forwarded-for');
  const key = process.env.INTERNAL_KEY;
  const response = await fetch(`${process.env.API_URL ?? 'http://localhost:4000'}/api/v1${path}`, {
    cache: 'no-store', signal: AbortSignal.timeout(8000), headers: visitor ? { 'x-forwarded-for': visitor, ...(key && { 'x-delica-visitor': visitor, 'x-delica-key': key }) } : undefined,
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`The API answered ${response.status} for ${path}`);
  return response.json() as Promise<T>;
}
