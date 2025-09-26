import type { NextApiRequest, NextApiResponse } from 'next'
import fs from 'fs'
import path from 'path'

export type FeedItem = {
  id: string;
  video: string;
  burnin?: string;
  enSrt?: string;
  hiSrt?: string;
  title?: string;
  creator?: string;
  hashtags?: string[];
  caption?: string;
  cover?: string;
  hls?: string;
  burninHls?: string;
  altHls?: Record<string, string>;
}

export default function handler(_req: NextApiRequest, res: NextApiResponse) {
  const baseDir = path.resolve(process.cwd(), process.env.OUTPUT_DIR || './output')
  fs.mkdirSync(baseDir, { recursive: true })
  const items: FeedItem[] = []

  const humanize = (s: string) => s.replace(/\.[^.]+$/, '').replace(/[_.-]+/g, ' ').replace(/\b\w/g, m => m.toUpperCase())

  const entries = fs.readdirSync(baseDir, { withFileTypes: true })
  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const dir = path.join(baseDir, entry.name)

    const metaPath = path.join(dir, 'metadata.json')
    if (fs.existsSync(metaPath)) {
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'))
        const topCreator = typeof meta?.creator === 'string' ? meta.creator : undefined
        const clips = Array.isArray(meta?.clips) ? meta.clips : []
        for (const c of clips) {
          if (!c?.file) continue
          const stem = String(c.file).replace(/\.mp4$/, '')
          const altLangs = Array.isArray(c.altAudioLangs) ? c.altAudioLangs : []
          const altHls: Record<string, string> = {}
          for (const lang of altLangs) {
            altHls[lang] = `/api/download?p=${encodeURIComponent(`${entry.name}/${stem}.${lang}.m3u8`)}`
          }
          items.push({
            id: `${entry.name}/${c.file}`,
            video: `/api/download?p=${encodeURIComponent(`${entry.name}/${c.file}`)}`,
            burnin: c.burninFile ? `/api/download?p=${encodeURIComponent(`${entry.name}/${c.burninFile}`)}` : undefined,
            enSrt: c.enSrt ? `/api/srt-to-vtt?p=${encodeURIComponent(`${entry.name}/${c.enSrt}`)}` : undefined,
            hiSrt: c.hiSrt ? `/api/srt-to-vtt?p=${encodeURIComponent(`${entry.name}/${c.hiSrt}`)}` : undefined,
            cover: c.cover ? `/api/download?p=${encodeURIComponent(`${entry.name}/${c.cover}`)}` : undefined,
            title: c.title || humanize(stem),
            creator: c.creator || topCreator || `@${entry.name.slice(0, 8)}`,
            hashtags: Array.isArray(c.hashtags) ? c.hashtags : ['#lingoreels', '#hindi', '#english'],
            caption: c.caption || '',
            hls: `/api/download?p=${encodeURIComponent(`${entry.name}/${stem}.m3u8`)}`,
            burninHls: c.burninFile ? `/api/download?p=${encodeURIComponent(`${entry.name}/${stem}.burnin.m3u8`)}` : undefined,
            altHls: Object.keys(altHls).length ? altHls : undefined,
          })
        }
        continue // skip fallback listing for this directory
      } catch (e) {
        // fall through to file scan if parse fails
      }
    }

    // Fallback: scan files
    const files = fs.readdirSync(dir)
    const mp4s = files.filter(f => f.endsWith('.mp4') && !f.endsWith('.burnin.mp4')).sort()
    for (const f of mp4s) {
      const stem = f.replace(/\.mp4$/, '')
      const en = files.find(x => x === `${stem}.en.srt`)
      const hi = files.find(x => x === `${stem}.hi.srt`)
      const burn = files.find(x => x === `${stem}.burnin.mp4`)
      const cover = files.find(x => x === `${stem}.jpg`)
      items.push({
        id: `${entry.name}/${f}`,
        video: `/api/download?p=${encodeURIComponent(`${entry.name}/${f}`)}`,
        burnin: burn ? `/api/download?p=${encodeURIComponent(`${entry.name}/${burn}`)}` : undefined,
        enSrt: en ? `/api/srt-to-vtt?p=${encodeURIComponent(`${entry.name}/${en}`)}` : undefined,
        hiSrt: hi ? `/api/srt-to-vtt?p=${encodeURIComponent(`${entry.name}/${hi}`)}` : undefined,
        cover: cover ? `/api/download?p=${encodeURIComponent(`${entry.name}/${cover}`)}` : undefined,
        title: humanize(stem),
        creator: `@${entry.name.slice(0, 8)}`,
        hashtags: ['#lingoreels', '#hindi', '#english'],
        hls: `/api/download?p=${encodeURIComponent(`${entry.name}/${stem}.m3u8`)}`,
        burninHls: burn ? `/api/download?p=${encodeURIComponent(`${entry.name}/${stem}.burnin.m3u8`)}` : undefined,
      })
    }
  }

  // Also include any loose mp4s directly under baseDir
  const rootFiles = fs.readdirSync(baseDir)
  const rootMp4s = rootFiles.filter(f => f.endsWith('.mp4') && !f.endsWith('.burnin.mp4'))
  for (const f of rootMp4s) {
    const stem = f.replace(/\.mp4$/, '')
    const en = fs.existsSync(path.join(baseDir, `${stem}.en.srt`)) ? `${stem}.en.srt` : undefined
    const hi = fs.existsSync(path.join(baseDir, `${stem}.hi.srt`)) ? `${stem}.hi.srt` : undefined
    const burn = fs.existsSync(path.join(baseDir, `${stem}.burnin.mp4`)) ? `${stem}.burnin.mp4` : undefined
    const cover = fs.existsSync(path.join(baseDir, `${stem}.jpg`)) ? `${stem}.jpg` : undefined
    items.push({
      id: f,
      video: `/api/download?p=${encodeURIComponent(f)}`,
      burnin: burn ? `/api/download?p=${encodeURIComponent(burn)}` : undefined,
      enSrt: en ? `/api/srt-to-vtt?p=${encodeURIComponent(en)}` : undefined,
      hiSrt: hi ? `/api/srt-to-vtt?p=${encodeURIComponent(hi)}` : undefined,
      cover: cover ? `/api/download?p=${encodeURIComponent(cover)}` : undefined,
      title: humanize(stem),
      creator: '@root',
      hashtags: ['#lingoreels', '#hindi', '#english'],
      hls: `/api/download?p=${encodeURIComponent(`${stem}.m3u8`)}`,
      burninHls: burn ? `/api/download?p=${encodeURIComponent(`${stem}.burnin.m3u8`)}` : undefined,
    })
  }

  res.status(200).json({ items })
}
