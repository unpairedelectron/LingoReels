import fs from 'fs';
import path from 'path';
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';

// Simple pluggable storage with FS default and optional S3
export type StorageDriver = 'fs' | 's3';

const DRIVER: StorageDriver = (process.env.STORAGE_DRIVER as StorageDriver) || 'fs';

const s3 = new S3Client({
  region: process.env.AWS_REGION || 'ap-south-1',
  credentials: process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY ? {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  } : undefined,
});

export async function putObject(opts: { key: string; body: Buffer | Uint8Array | string; contentType?: string }) {
  if (DRIVER === 's3') {
    const Bucket = process.env.AWS_S3_BUCKET!;
    await s3.send(new PutObjectCommand({ Bucket, Key: opts.key, Body: opts.body, ContentType: opts.contentType }));
    return { ok: true, url: `s3://${Bucket}/${opts.key}` };
  }
  const base = path.resolve(process.cwd(), process.env.OUTPUT_DIR || 'output');
  const file = path.join(base, opts.key);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, opts.body);
  return { ok: true, url: `/api/download?p=${encodeURIComponent(opts.key)}` };
}

export function getFsPath(key: string) {
  const base = path.resolve(process.cwd(), process.env.OUTPUT_DIR || 'output');
  return path.join(base, key);
}
