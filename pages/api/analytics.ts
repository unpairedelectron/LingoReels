import type { NextApiRequest, NextApiResponse } from 'next'

// Minimal event collector. Writes to console or to a file when ANALYTICS_FILE is set.
import fs from 'fs'
import path from 'path'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'OPTIONS') { res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Headers', 'Content-Type'); return res.status(200).end() }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  res.setHeader('Access-Control-Allow-Origin', '*')
  const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body
  const event = {
    t: new Date().toISOString(),
    ip: (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').toString(),
    ua: req.headers['user-agent'] || '',
    ...body,
  }
  if (process.env.ANALYTICS_FILE) {
    const file = path.resolve(process.cwd(), process.env.ANALYTICS_FILE)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.appendFileSync(file, JSON.stringify(event) + '\n')
  } else {
    console.log('[analytics]', event)
  }
  res.status(200).json({ ok: true })
}
