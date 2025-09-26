import type { NextApiRequest, NextApiResponse } from 'next'
import fs from 'fs'
import path from 'path'
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3'

const useS3 = process.env.STORAGE_DRIVER === 's3'
const s3 = new S3Client({
  region: process.env.AWS_REGION || 'ap-south-1',
  credentials:
    process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY
      ? {
          accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
          secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
        }
      : undefined,
})

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const rel = (req.query.p as string) || (req.query.f as string) || ''
  const baseDir = path.resolve(process.cwd(), process.env.OUTPUT_DIR || './output')
  const target = path.resolve(baseDir, rel)
  const ext = path.extname(target).toLowerCase()
  const type =
    ext === '.mp4'
      ? 'video/mp4'
      : ext === '.srt'
      ? 'text/plain; charset=utf-8'
      : ext === '.vtt'
      ? 'text/vtt; charset=utf-8'
      : ext === '.m3u8'
      ? 'application/vnd.apple.mpegurl'
      : ext === '.ts'
      ? 'video/mp2t'
      : ext === '.jpg'
      ? 'image/jpeg'
      : ext === '.png'
      ? 'image/png'
      : 'application/octet-stream'
  res.setHeader('Content-Type', type)
  res.setHeader('X-Content-Type-Options', 'nosniff')
  // Cache policy: manifests no-cache; segments/mp4 long cache; text short cache
  if (ext === '.m3u8') {
    res.setHeader('Cache-Control', 'no-cache')
  } else if (ext === '.ts' || ext === '.mp4' || ext === '.jpg' || ext === '.png') {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
  } else if (ext === '.vtt' || ext === '.srt') {
    res.setHeader('Cache-Control', 'public, max-age=60')
  }

  if (useS3) {
    try {
      const Bucket = process.env.AWS_S3_BUCKET!
      const resp = await s3.send(new GetObjectCommand({ Bucket, Key: rel }))
      const body = resp.Body as any
      if (body?.pipe) {
        body.pipe(res)
      } else if (Buffer.isBuffer(body)) {
        res.end(body)
      } else {
        const chunks: any[] = []
        for await (const chunk of body) chunks.push(chunk)
        res.end(Buffer.concat(chunks))
      }
      return
    } catch (e: any) {
      if (process.env.NODE_ENV !== 'production') console.error('S3 download error', e)
      return res.status(404).json({ error: 'Not found' })
    }
  }

  if (!target.startsWith(baseDir)) return res.status(400).json({ error: 'Invalid path' })
  if (!fs.existsSync(target)) return res.status(404).json({ error: 'Not found' })
  fs.createReadStream(target).pipe(res)
}
