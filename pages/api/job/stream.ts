import type { NextApiRequest, NextApiResponse } from 'next'
import fs from 'fs'
import path from 'path'

export const config = {
  api: {
    bodyParser: false,
  },
}

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  const id = (req.query.id as string) || ''
  if (!id) {
    res.status(400).json({ error: 'id required' })
    return
  }

  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache, no-transform')
  res.setHeader('Connection', 'keep-alive')

  // Send an initial comment to open stream
  res.write(': connected\n\n')

  const base = path.resolve(process.cwd(), process.env.OUTPUT_DIR || 'output')
  const jobsDir = path.join(base, 'jobs')
  const workDir = path.join(base, id)
  const seedPath = path.join(jobsDir, `${id}.json`)
  const logPath = path.join(workDir, 'process.log')

  let lastPayload = ''
  let closed = false

  function computeState() {
    let status: 'queued'|'running'|'done'|'error' = 'queued'
    let percent: number | undefined
    let logTail: string | undefined

    if (fs.existsSync(seedPath)) {
      try {
        const j = JSON.parse(fs.readFileSync(seedPath, 'utf8'))
        if (j?.status === 'running' || j?.status === 'queued' || j?.status === 'done' || j?.status === 'error') status = j.status
      } catch {}
    }
    if (fs.existsSync(path.join(workDir, 'metadata.json'))) {
      status = 'done'
      percent = 100
    } else if (fs.existsSync(workDir)) {
      if (status !== 'error') status = 'running'
    }

    if (fs.existsSync(logPath)) {
      try {
        const buf = fs.readFileSync(logPath)
        logTail = buf.toString('utf8').slice(-2000)
      } catch {}
    }

    const payload = JSON.stringify({ id, status, percent, logTail })
    return payload
  }

  function sendNow(payload: string) {
    if (closed) return
    // Skip if unchanged
    if (payload === lastPayload) return
    lastPayload = payload
    res.write(`data: ${payload}\n\n`)
  }

  // Initial send
  try { sendNow(computeState()) } catch {}

  // Heartbeat every 15s to keep connection alive
  const ping = setInterval(() => { if (!closed) res.write(': ping\n\n') }, 15000)

  // Poll file state lightly (fs.watch can be unreliable across platforms)
  const poll = setInterval(() => {
    try {
      const p = computeState()
      sendNow(p)
      // Close when done/error
      const { status } = JSON.parse(p)
      if (status === 'done' || status === 'error') {
        cleanup()
      }
    } catch {}
  }, 1200)

  function cleanup() {
    if (closed) return
    closed = true
    clearInterval(ping)
    clearInterval(poll)
    try { res.write(': bye\n\n') } catch {}
    try { res.end() } catch {}
  }

  req.on('close', cleanup)
}
