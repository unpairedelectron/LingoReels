import { NextResponse } from 'next/server'
import sitemap from '../sitemap'

export const revalidate = 3600
export const runtime = 'nodejs'

export async function GET() {
  const entries = sitemap()
  const lastModified = entries.reduce((latest, e) => {
    const lm = e.lastModified instanceof Date ? e.lastModified : new Date(e.lastModified as any)
    return lm > latest ? lm : latest
  }, new Date(0))
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">` +
    entries.map(e => {
      return `<url><loc>${e.url}</loc><lastmod>${new Date(e.lastModified || lastModified).toISOString()}</lastmod>` +
        (e.changeFrequency ? `<changefreq>${e.changeFrequency}</changefreq>` : '') +
        (typeof e.priority === 'number' ? `<priority>${e.priority.toFixed(1)}</priority>` : '') +
        `</url>`
    }).join('') +
    `</urlset>`

  const res = new NextResponse(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400',
      'Last-Modified': lastModified.toUTCString(),
    }
  })
  return res
}
