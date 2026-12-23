import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileTypeFromBuffer } from 'file-type';
import sharp from 'sharp';
import type { MediaView } from '@delica/shared';
import { db } from '../db';
import type { Media, MediaType } from '../generated/prisma/client';
import { env } from '../env';
import { AppError, invalid } from './errors';

const MB = 1024 * 1024;
export const MAX_UPLOAD = 50 * MB;
const IMAGES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/heic'];
const VIDEOS = ['video/mp4', 'video/webm', 'video/quicktime'];

/** Swap these two functions for an S3 client to store files elsewhere. */
async function store(key: string, data: Buffer) {
  await mkdir(env.UPLOAD_DIR, { recursive: true });
  await writeFile(join(env.UPLOAD_DIR, key), data);
}
export const mediaUrl = (id: string) => `/api/v1/files/${id}`;
export const mediaView = (m: Media): MediaView => ({ id: m.id, url: mediaUrl(m.id), name: m.name, type: m.type });

/** The type is read from the file's own bytes, never from its name. Photos are re-encoded, which removes GPS and camera data. */
export async function saveUpload(ownerId: string, name: string, data: Buffer, isPrivate: boolean) {
  const mime = (await fileTypeFromBuffer(data))?.mime ?? '';
  const id = randomUUID();
  let file: { data: Buffer; mime: string; ext: string; type: MediaType };
  if (IMAGES.includes(mime)) {
    if (data.length > 10 * MB) throw new AppError(413, 'FILE_TOO_LARGE', 'Photos can be up to 10 MB.');
    const webp = await sharp(data, { limitInputPixels: 50_000_000 }).rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer()
      .catch(() => { throw new AppError(415, 'UNSUPPORTED_FILE', 'This photo could not be read. Try a JPG or PNG.'); });
    file = { data: webp, mime: 'image/webp', ext: 'webp', type: 'photo' };
  } else if (VIDEOS.includes(mime)) {
    file = { data, mime, ext: mime === 'video/webm' ? 'webm' : mime === 'video/mp4' ? 'mp4' : 'mov', type: 'video' };
  } else if (mime === 'application/pdf') {
    if (data.length > 10 * MB) throw new AppError(413, 'FILE_TOO_LARGE', 'PDF files can be up to 10 MB.');
    file = { data, mime, ext: 'pdf', type: 'document' };
  } else {
    throw new AppError(415, 'UNSUPPORTED_FILE', 'Use a JPG, PNG, WebP, MP4, WebM or PDF file.');
  }
  const key = `${id}.${file.ext}`;
  await store(key, file.data);
  return db.media.create({ data: { id, ownerId, key, name: name.slice(0, 120), mime: file.mime, type: file.type, size: file.data.length, isPrivate } });
}

/** Files are referenced by id. Only the person who uploaded a file can attach it. */
export async function ownMedia(ownerId: string, ids: string[], field: string, types: MediaType[]) {
  const rows = await db.media.findMany({ where: { id: { in: ids }, ownerId } });
  return ids.map((id) => {
    const media = rows.find((row) => row.id === id);
    if (!media) throw invalid(field, 'Upload this file again');
    if (!types.includes(media.type)) throw invalid(field, 'This type of file cannot be used here');
    return media;
  });
}
