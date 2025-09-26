import fs from 'fs'
import path from 'path'

export const runtime = 'nodejs'

export default async function DownloadsPage() {
  const dir = process.env.OUTPUT_DIR || './output'
  const p = path.join(process.cwd(), dir)
  let files: string[] = []
  try { files = fs.readdirSync(p).filter(f => f.endsWith('.mp4')) } catch {}

  return (
    <main className="space-y-6">
      <h1 className="text-2xl font-semibold">Downloads</h1>
      <ul className="space-y-2">
        {files.map(f => (
          <li key={f}><a className="underline" href={`/api/download?f=${encodeURIComponent(f)}`}>{f}</a></li>
        ))}
      </ul>
      {!files.length && <p>No files yet.</p>}
    </main>
  )
}
