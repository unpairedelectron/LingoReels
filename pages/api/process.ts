import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import path from 'path'
import fs from 'fs'
import { spawn } from 'child_process'
import { randomUUID } from 'crypto'
import { rateLimit, keyFromReq } from '../../lib/rate-limit'

const BodySchema = z.object({
  filename: z.string().min(1),
  action: z.enum(['subtitles','smart_cuts','voiceover']),
  template: z.string().min(1).max(40).optional(),
  voiceoverMode: z.enum(['mix','replace']).optional(),
  bgmPlaceholder: z.boolean().optional(),
  // Smart Cuts 2.0 extras
  smartTips: z.object({
    silence: z.boolean().optional(),
    filler: z.boolean().optional(),
    deadAir: z.boolean().optional(),
    jumpCut: z.boolean().optional(),
  }).optional(),
  trimStartSec: z.number().int().min(0).optional(),
  trimEndSec: z.number().int().min(1).optional(),
  // Brand preset (Black)
  brandPreset: z.string().min(1).max(40).optional(),
  // New: target languages for dubbing (guarded by caps on UI)
  targetLanguages: z.array(z.string().min(2).max(5)).max(5).optional(),
})

// Minimal cookie reader to infer flavor without importing API route code
type Flavor = 'consumer'|'black'
function readFlavor(req: NextApiRequest): Flavor {
  const fromCookies = (req as any).cookies?.app_flavor as Flavor | undefined
  if (fromCookies === 'consumer' || fromCookies === 'black') return fromCookies
  const raw = req.headers.cookie || ''
  const m = raw.match(/(?:^|; )app_flavor=([^;]+)/)
  const v = m ? decodeURIComponent(m[1]) : undefined
  return (v === 'black' || v === 'consumer') ? v : 'consumer'
}

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  // Basic rate limit: 30 process jobs / 5 minutes per IP
  const rl = rateLimit(keyFromReq(req), { windowMs: 5 * 60_000, max: 30 })
  if (!rl.ok) {
    res.setHeader('Retry-After', String(Math.ceil((rl.retryAfterMs || 1000)/1000)))
    return res.status(429).json({ error: 'Too many jobs, please try later.' })
  }

  const parsed = BodySchema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten().formErrors.join('; ') })

  const { filename, action, template, voiceoverMode, bgmPlaceholder, smartTips, trimStartSec, trimEndSec, brandPreset, targetLanguages } = parsed.data
  const uploadsDir = path.join(process.cwd(), 'uploads')
  const inputPath = path.join(uploadsDir, filename)
  if (!fs.existsSync(inputPath)) return res.status(404).json({ error: 'Uploaded file not found' })

  // Validate targetLanguages against flavor caps and allowlist
  const flavor = readFlavor(req)
  const isBlack = flavor === 'black'
  const allow: ReadonlyArray<string> = isBlack ? ['hi','en','es','ta','te'] : ['hi']
  const maxLangs = isBlack ? 3 : 1
  let cleanTargets: string[] | undefined = undefined
  if (Array.isArray(targetLanguages) && targetLanguages.length) {
    const norm = Array.from(new Set(targetLanguages.map(s => String(s).trim().toLowerCase()).filter(Boolean)))
    const invalid = norm.filter(code => !allow.includes(code))
    if (invalid.length) {
      return res.status(400).json({ error: `Unsupported languages for ${flavor}: ${invalid.join(', ')}` })
    }
    if (norm.length > maxLangs) {
      return res.status(400).json({ error: `Too many languages: requested ${norm.length}, max ${maxLangs} for ${flavor}` })
    }
    cleanTargets = norm
  }

  const jobId = randomUUID().slice(0, 12)
  // analytics (fire-and-forget)
  try { fetch(process.env.NEXT_PUBLIC_SITE_URL ? `${process.env.NEXT_PUBLIC_SITE_URL}/api/analytics` : 'http://localhost:3000/api/analytics', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ event: 'job_created', action, flavor, targets: cleanTargets?.length || 0 }) }).catch(()=>{}) } catch {}
  const jobsDir = path.join(process.cwd(), process.env.OUTPUT_DIR || 'output', 'jobs')
  fs.mkdirSync(jobsDir, { recursive: true })
  const jobPath = path.join(jobsDir, `${jobId}.json`)
  fs.writeFileSync(jobPath, JSON.stringify({ id: jobId, action, template: template || null, input: filename, createdAt: new Date().toISOString(), status: 'running' }, null, 2))

  // Map action to env flags for process-one.mjs
  const env: NodeJS.ProcessEnv = { ...process.env, JOB_ID: jobId }
  if (action === 'subtitles') {
    env.BURN_IN_SUBS = 'true'
    env.HINDI_TTS = 'false'
  } else if (action === 'smart_cuts') {
    env.BURN_IN_SUBS = 'false'
    env.HINDI_TTS = 'false'
  } else if (action === 'voiceover') {
    env.BURN_IN_SUBS = 'true'
    env.HINDI_TTS = 'true'
    env.HINDI_TTS_MODE = voiceoverMode || env.HINDI_TTS_MODE || 'mix'
  }
  if (template) env.TEMPLATE = template
  if (brandPreset) env.BRAND_PRESET = brandPreset
  if (bgmPlaceholder) env.BGM_PLACEHOLDER = 'true'
  if (typeof trimStartSec === 'number') env.TRIM_START_SEC = String(trimStartSec)
  if (typeof trimEndSec === 'number') env.TRIM_END_SEC = String(trimEndSec)
  if (smartTips) env.SMART_TIPS_JSON = JSON.stringify(smartTips)
  if (cleanTargets && cleanTargets.length) env.TARGET_LANGS_JSON = JSON.stringify(cleanTargets)

  const script = path.join(process.cwd(), 'scripts', 'process-one.mjs')
  const child = spawn(process.execPath, [script, inputPath], {
    env,
    cwd: process.cwd(),
    stdio: 'pipe',
    detached: true
  })

  // basic logging
  const base = path.resolve(process.cwd(), process.env.OUTPUT_DIR || 'output')
  const workDir = path.join(base, jobId)
  fs.mkdirSync(workDir, { recursive: true })
  const logPath = path.join(workDir, 'process.log')
  const log = fs.createWriteStream(logPath, { flags: 'a' })
  child.stdout?.on('data', (d) => log.write(d))
  child.stderr?.on('data', (d) => log.write(d))
  child.on('exit', (code) => {
    try {
      const jobsDir = path.join(base, 'jobs')
      const seedPath = path.join(jobsDir, `${jobId}.json`)
      const obj = fs.existsSync(seedPath) ? JSON.parse(fs.readFileSync(seedPath,'utf8')) : {}
      obj.status = code === 0 ? 'done' : 'error'
      obj.endedAt = new Date().toISOString()
      obj.code = code
      fs.writeFileSync(seedPath, JSON.stringify(obj, null, 2))
    } catch {}
    try { log.end() } catch {}
  })

  child.unref()
  return res.status(200).json({ ok: true, jobId, pid: child.pid })
}
