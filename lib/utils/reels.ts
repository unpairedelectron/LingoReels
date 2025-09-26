import fs from 'fs'
import path from 'path'

export type ReelClip = {
  id: string
  title: string
  video: string
  hls?: string
  burnin?: string
  enSrt?: string
  hiSrt?: string
  burninHls?: string
  altHls?: Record<string,string>
  mtime?: Date
  cover?: string
  altLangs?: string[]
  durationSec?: number
  keywords?: string[]
  transcript?: string
}

export function idToSlug(id: string) {
  return id.replace(/[\\/]/g, '--')
}

export function slugToId(slug: string) {
  return slug.replace(/--/g, '/')
}

// Load a single clip by id (folder/file.mp4) using metadata.json preference.
export function loadClip(id: string): ReelClip | null {
  const [folder, file] = id.split(/\//)
  if (!folder || !file) return null
  const baseDir = path.resolve(process.cwd(), process.env.OUTPUT_DIR || './output')
  const dir = path.join(baseDir, folder)
  if (!fs.existsSync(dir)) return null
  const metaPath = path.join(dir, 'metadata.json')
  try {
    if (fs.existsSync(metaPath)) {
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'))
      const clips = Array.isArray(meta?.clips) ? meta.clips : []
      const match = clips.find((c: any) => c?.file === file)
      if (match) {
        const stem = file.replace(/\.mp4$/, '')
        const altLangs = Array.isArray(match.altAudioLangs) ? match.altAudioLangs : []
        const altHls: Record<string,string> = {}
        for (const lang of altLangs) altHls[lang] = `/api/download?p=${encodeURIComponent(`${folder}/${stem}.${lang}.m3u8`)}`
        const filePath = path.join(dir, file)
        const stat = fs.existsSync(filePath) ? fs.statSync(filePath) : null
        return {
          id,
          title: match.title || stem,
          video: `/api/download?p=${encodeURIComponent(`${folder}/${file}`)}`,
          burnin: match.burninFile ? `/api/download?p=${encodeURIComponent(`${folder}/${match.burninFile}`)}` : undefined,
          enSrt: match.enSrt ? `/api/srt-to-vtt?p=${encodeURIComponent(`${folder}/${match.enSrt}`)}` : undefined,
          hiSrt: match.hiSrt ? `/api/srt-to-vtt?p=${encodeURIComponent(`${folder}/${match.hiSrt}`)}` : undefined,
          hls: `/api/download?p=${encodeURIComponent(`${folder}/${stem}.m3u8`)}`,
          burninHls: match.burninFile ? `/api/download?p=${encodeURIComponent(`${folder}/${stem}.burnin.m3u8`)}` : undefined,
          altHls: Object.keys(altHls).length ? altHls : undefined,
          mtime: stat?.mtime,
          cover: match.covers && match.covers[1] ? `/api/download?p=${encodeURIComponent(`${folder}/${match.covers[1]}`)}` : (match.cover ? `/api/download?p=${encodeURIComponent(`${folder}/${match.cover}`)}` : undefined),
          altLangs: altLangs.length ? altLangs : undefined,
          durationSec: typeof match.start === 'number' && typeof match.end === 'number' ? (match.end - match.start) : undefined,
          transcript: match.text || undefined,
          keywords: Array.isArray(match.hashtags) ? match.hashtags.map((h:string)=>h.replace(/^#/,'')).slice(0,10) : undefined,
        }
      }
    }
    const filePath = path.join(dir, file)
    if (fs.existsSync(filePath)) {
      const stem = file.replace(/\.mp4$/, '')
      const stat = fs.statSync(filePath)
      return {
        id,
        title: stem,
        video: `/api/download?p=${encodeURIComponent(`${folder}/${file}`)}`,
        hls: `/api/download?p=${encodeURIComponent(`${folder}/${stem}.m3u8`)}`,
        mtime: stat.mtime,
      }
    }
  } catch {}
  return null
}

// Collect latest N clips across all job folders sorted by modification time (desc)
export function collectLatestClips(limit: number): ReelClip[] {
  const baseDir = path.resolve(process.cwd(), process.env.OUTPUT_DIR || './output')
  if (!fs.existsSync(baseDir)) return []
  const results: ReelClip[] = []
  const dirents = fs.readdirSync(baseDir, { withFileTypes: true })
  for (const d of dirents) {
    if (!d.isDirectory()) continue
    const dir = path.join(baseDir, d.name)
    const metaPath = path.join(dir, 'metadata.json')
    try {
      if (fs.existsSync(metaPath)) {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'))
        const clips = Array.isArray(meta?.clips) ? meta.clips : []
        for (const c of clips) {
          if (!c?.file) continue
          const fullId = `${d.name}/${c.file}`
          const loaded = loadClip(fullId)
            ;(loaded) && results.push(loaded)
          if (results.length >= limit) break
        }
        if (results.length >= limit) break
        continue
      }
      const files = fs.readdirSync(dir).filter(f => f.endsWith('.mp4') && !f.endsWith('.burnin.mp4'))
      for (const f of files) {
        const loaded = loadClip(`${d.name}/${f}`)
        loaded && results.push(loaded)
        if (results.length >= limit) break
      }
      if (results.length >= limit) break
    } catch { }
  }
  return results.sort((a, b) => (b.mtime?.getTime() || 0) - (a.mtime?.getTime() || 0)).slice(0, limit)
}
