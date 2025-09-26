import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import { rateLimit, keyFromReq } from '../../lib/rate-limit'

const Body = z.object({
  text: z.string().max(4000).optional(),
  title: z.string().max(200).optional(),
  hashtags: z.array(z.string()).max(20).optional(),
  // files are moderated offline by process-one.mjs; this just records flags
  jobId: z.string().optional(),
})

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const rl = rateLimit(keyFromReq(req), { windowMs: 60_000, max: 60 })
  if (!rl.ok) return res.status(429).json({ error: 'rate limited' })

  const parsed = Body.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'bad request' })

  // Placeholder: integrate a real moderation service later
  const { text, title } = parsed.data
  const flags: string[] = []
  const str = [text, title].filter(Boolean).join(' ')
  if (/\b(nazi|suicide|murder|rape)\b/i.test(str)) flags.push('blocked_terms')

  return res.status(200).json({ ok: true, flags })
}
