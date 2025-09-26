import type { MetadataRoute } from 'next'
import fs from 'fs'
import path from 'path'

export const runtime = 'nodejs'

// Revalidate sitemap periodically so new reels appear without full rebuild.
export const revalidate = 3600 // seconds (1 hour)

// Helper to safely collect reel clip identifiers from OUTPUT_DIR similar to /api/feed.
function collectReelIds(limit: number): { id: string; mtime: Date }[] {
  const out: { id: string; mtime: Date }[] = []
  try {
    const baseDir = path.resolve(process.cwd(), process.env.OUTPUT_DIR || './output')
    if (!fs.existsSync(baseDir)) return out
    const entries = fs.readdirSync(baseDir, { withFileTypes: true })
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      const dir = path.join(baseDir, entry.name)
      // Prefer metadata.json for structured clips
      const metaPath = path.join(dir, 'metadata.json')
      if (fs.existsSync(metaPath)) {
        try {
          const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'))
          const clips = Array.isArray(meta?.clips) ? meta.clips : []
          for (const c of clips) {
            if (!c?.file) continue
            const filePath = path.join(dir, c.file)
            const stat = fs.existsSync(filePath) ? fs.statSync(filePath) : null
            out.push({ id: `${entry.name}/${c.file}`, mtime: stat?.mtime || new Date() })
            if (out.length >= limit) return out
          }
          continue
        } catch { /* fall through */ }
      }
      // Fallback: scan mp4s
      const files = fs.readdirSync(dir).filter(f => f.endsWith('.mp4') && !f.endsWith('.burnin.mp4'))
      for (const f of files) {
        const filePath = path.join(dir, f)
        const stat = fs.statSync(filePath)
        out.push({ id: `${entry.name}/${f}`, mtime: stat.mtime })
        if (out.length >= limit) return out
      }
      if (out.length >= limit) return out
    }
  } catch { /* ignore errors for sitemap robustness */ }
  return out
}

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'
  const now = new Date()

  // Static core routes with SEO weightings.
  const staticRoutes: { path: string; priority: number; changeFrequency: MetadataRoute.Sitemap[0]['changeFrequency'] }[] = [
    { path: '/', priority: 1.0, changeFrequency: 'daily' },
    { path: '/reels', priority: 0.9, changeFrequency: 'hourly' },
    { path: '/explore', priority: 0.85, changeFrequency: 'hourly' },
    { path: '/upload', priority: 0.7, changeFrequency: 'weekly' },
    { path: '/profile', priority: 0.5, changeFrequency: 'weekly' },
    { path: '/downloads', priority: 0.4, changeFrequency: 'weekly' },
    { path: '/status', priority: 0.3, changeFrequency: 'daily' },
    { path: '/terms', priority: 0.2, changeFrequency: 'yearly' },
    { path: '/privacy', priority: 0.2, changeFrequency: 'yearly' },
  ]

  const entries: MetadataRoute.Sitemap = staticRoutes.map(r => ({
    url: `${base}${r.path}`,
    lastModified: now,
    changeFrequency: r.changeFrequency,
    priority: r.priority,
  }))

  // Dynamic reel detail pages (future): if a detail route pattern exists (e.g. /reels/[slug]).
  // We tentatively map id to slug by replacing slashes with '--'. Only included if ENABLE_REEL_DETAIL_SITEMAP != 'false'.
  if (process.env.ENABLE_REEL_DETAIL_SITEMAP !== 'false') {
    const max = parseInt(process.env.SITEMAP_MAX_REELS || '200', 10)
    const reelIds = collectReelIds(max)
    for (const r of reelIds) {
      const slug = r.id.replace(/[\\/]/g, '--')
      // Skip if slug would be empty or malformed.
      if (!slug) continue
      entries.push({
        url: `${base}/reels/${slug}`,
        lastModified: r.mtime || now,
        changeFrequency: 'weekly',
        priority: 0.6,
      })
    }
  }

  return entries
}

// NOTE: To expose a Last-Modified HTTP header for /sitemap.xml, create app/sitemap/route.ts
// and forward to this generator while setting headers. This file only provides XML body.
// For very large catalogs, consider persisting a JSON cache of collectReelIds() results in /tmp.
// Caching collectReelIds() results in-memory is recommended for improved performance,
// especially if the reel catalog is large or OUTPUT_DIR is on a network filesystem.
