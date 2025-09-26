import type { NextApiRequest, NextApiResponse } from 'next'
import fs from 'fs'
import path from 'path'
import { z } from 'zod'

export const config = { api: { bodyParser: true } }

const ClipUpdateSchema = z.object({
  file: z.string().min(1, 'file required'),
  title: z.string().min(1).max(200).optional(),
  hashtags: z.array(z.string().min(1).max(100)).max(20).optional(),
  caption: z.string().min(1).max(500).optional(),
  creator: z.string().min(1).max(50).optional(),
})

const BodySchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]{6,}$/),
  creator: z.string().min(1).max(50).optional(),
  clips: z.array(ClipUpdateSchema).optional(),
})

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const parse = BodySchema.safeParse(req.body)
  if (!parse.success) {
    const issues = parse.error.issues.map(i => `${i.path.join('.')}: ${i.message}`)
    return res.status(400).json({ error: 'Invalid payload', issues })
  }
  const { id, creator, clips } = parse.data

  const baseDir = path.resolve(process.cwd(), process.env.OUTPUT_DIR || './output')
  const workDir = path.resolve(baseDir, id)
  if (!workDir.startsWith(baseDir)) return res.status(400).json({ error: 'Invalid id' })
  if (!fs.existsSync(workDir)) return res.status(404).json({ error: 'Work directory not found' })

  const metaPath = path.join(workDir, 'metadata.json')
  let metadata: any = { id, clips: [] as any[] }
  try {
    if (fs.existsSync(metaPath)) {
      metadata = JSON.parse(fs.readFileSync(metaPath, 'utf8'))
      if (!Array.isArray(metadata.clips)) metadata.clips = []
    }
  } catch {
    // keep default
  }

  if (creator) {
    metadata.creator = creator
  }

  if (clips && clips.length) {
    for (const upd of clips) {
      const idx = metadata.clips.findIndex((c: any) => c?.file === upd.file)
      if (idx === -1) continue
      const cur = metadata.clips[idx] || {}
      metadata.clips[idx] = {
        ...cur,
        title: upd.title ?? cur.title,
        hashtags: upd.hashtags ?? cur.hashtags,
        caption: upd.caption ?? cur.caption,
        creator: upd.creator ?? cur.creator,
      }
    }
  }

  try {
    fs.writeFileSync(metaPath, JSON.stringify(metadata, null, 2))
  } catch (e: any) {
    return res.status(500).json({ error: e?.message || 'Failed to write metadata' })
  }

  res.status(200).json({ ok: true, metadata })
}
