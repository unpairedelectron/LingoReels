import type { NextApiRequest, NextApiResponse } from 'next'
import fs from 'fs'
import path from 'path'

function srtToVtt(srt: string) {
  const body = srt.replace(/\r/g, '').split('\n').map(line => line.replace(',', '.')).join('\n')
  return `WEBVTT\n\n${body}`
}

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  const rel = (req.query.p as string) || ''
  const baseDir = path.resolve(process.cwd(), process.env.OUTPUT_DIR || './output')
  const target = path.resolve(baseDir, rel)
  if (!target.startsWith(baseDir)) return res.status(400).json({ error: 'Invalid path' })
  if (!fs.existsSync(target)) return res.status(404).json({ error: 'Not found' })
  const data = fs.readFileSync(target, 'utf8')
  const vtt = srtToVtt(data)
  res.setHeader('Content-Type', 'text/vtt; charset=utf-8')
  res.send(vtt)
}
