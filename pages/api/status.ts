import type { NextApiRequest, NextApiResponse } from 'next'
import fs from 'fs'
import path from 'path'

export default function handler(_req: NextApiRequest, res: NextApiResponse) {
  const baseDir = path.resolve(process.cwd(), process.env.OUTPUT_DIR || './output')
  const jobsDir = path.join(baseDir, 'jobs')
  const out: any = { jobs: { running: 0, done: 0, error: 0 }, clips: { count: 0, altLangs: 0 } }

  try {
    if (fs.existsSync(jobsDir)) {
      const files = fs.readdirSync(jobsDir).filter(f => f.endsWith('.json'))
      for (const f of files) {
        try {
          const j = JSON.parse(fs.readFileSync(path.join(jobsDir, f), 'utf8'))
          if (j?.status === 'running' || j?.status === 'queued') out.jobs.running++
          else if (j?.status === 'done') out.jobs.done++
          else if (j?.status === 'error') out.jobs.error++
        } catch {}
      }
    }
  } catch {}

  try {
    // count clips by scanning metadata
    const entries = fs.readdirSync(baseDir, { withFileTypes: true })
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      const metaPath = path.join(baseDir, entry.name, 'metadata.json')
      if (!fs.existsSync(metaPath)) continue
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'))
        const arr = Array.isArray(meta?.clips) ? meta.clips : []
        out.clips.count += arr.length
        for (const c of arr) if (Array.isArray(c.altAudioLangs)) out.clips.altLangs += c.altAudioLangs.length
      } catch {}
    }
  } catch {}

  res.setHeader('Cache-Control', 'no-store')
  return res.status(200).json(out)
}
