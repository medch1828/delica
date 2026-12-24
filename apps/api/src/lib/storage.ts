import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import type { ReadableStream } from 'node:stream/web';
import { get, put } from '@vercel/blob';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { env } from '../env';
import { notFound } from './errors';

/** Files go to a private Vercel Blob store when one is connected, and to the folder UPLOAD_DIR otherwise. */
export const inBlobStore = Boolean(env.BLOB_STORE_ID || env.BLOB_READ_WRITE_TOKEN);

export async function storeFile(key: string, data: Buffer, mime: string) {
  if (inBlobStore) {
    await put(key, data, { access: 'private', contentType: mime });
    return;
  }
  await mkdir(env.UPLOAD_DIR, { recursive: true });
  await writeFile(join(env.UPLOAD_DIR, key), data);
}

export async function sendStored(req: FastifyRequest, reply: FastifyReply, key: string) {
  if (!inBlobStore) return reply.sendFile(key, { cacheControl: false });
  const { range } = req.headers;
  const file = await get(key, { access: 'private', headers: range ? { range } : undefined });
  if (!file?.stream) throw notFound('This file');
  reply.header('accept-ranges', 'bytes');
  for (const name of ['content-length', 'content-range']) {
    const value = file.headers.get(name);
    if (value) reply.header(name, value);
  }
  return reply.status(file.headers.has('content-range') ? 206 : 200).send(Readable.fromWeb(file.stream as ReadableStream));
}
