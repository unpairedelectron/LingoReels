import type { NextApiRequest, NextApiResponse } from 'next'
import OpenAI from 'openai'
import { execFile } from 'child_process'

export default async function handler(_req: NextApiRequest, res: NextApiResponse) {
  const key = process.env.OPENAI_API_KEY
  if (!key) return res.status(200).json({ ok: false, openaiKey: false, message: 'OPENAI_API_KEY missing (restart dev server after setting .env)' })

  const baseURL = process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1'
  const modelId = process.env.HEALTH_MODEL || 'gpt-4o-mini'
  const out: any = { ok: false, openaiKey: true, baseURL, modelWanted: modelId }
  try {
    const client = new OpenAI({ apiKey: key, baseURL })
    const r = await client.models.retrieve(modelId)
    out.model = r.id
    out.organization = (r as any).owned_by || 'unknown'
  } catch (e: any) {
    const code = e?.code || e?.status
    const cause = e?.cause?.code || e?.error?.code
    const message = e?.message || String(e)

    let hint = ''
    if (cause === 'ENOTFOUND' || code === 'ENOTFOUND') hint = 'DNS lookup failed. Check internet/proxy settings and allowlist the OpenAI domain.'
    else if (cause === 'ECONNREFUSED' || cause === 'ECONNRESET') hint = 'TLS/Firewall blocked connection. If on corporate network, set HTTPS_PROXY and company CA via NODE_EXTRA_CA_CERTS.'
    else if (code === 'ETIMEDOUT' || cause === 'ETIMEDOUT') hint = 'Connection timed out. Verify proxy/firewall and outbound access to the baseURL.'
    else if (e?.status === 404 || code === 'model_not_found') hint = 'Model not available for this API key. Change HEALTH_MODEL or enable access to the model.'
    else if (e?.status === 401) hint = 'Unauthorized. Check OPENAI_API_KEY.'

    out.openaiError = message
    out.openaiCode = code
    out.openaiCause = cause
    out.message = hint || message
  }

  // ffmpeg check
  out.ffmpeg = { ok: false }
  try {
    await new Promise<void>((resolve, reject) => {
      execFile('ffmpeg', ['-version'], { timeout: 4000 }, (err, stdout) => {
        if (err) return reject(err)
        out.ffmpeg = { ok: true, version: (stdout || '').split('\n')[0] }
        resolve()
      })
    })
  } catch (e: any) {
    out.ffmpeg = { ok: false, error: e?.message || String(e) }
  }

  const storage = (process.env.STORAGE_DRIVER || 'fs')
  const s3Ready = storage === 's3' ? Boolean(process.env.AWS_S3_BUCKET && process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY) : true
  const authReady = Boolean(process.env.CREATOR_EMAIL && process.env.CREATOR_PASS)

  out.ok = !!(out.model && out.ffmpeg?.ok && s3Ready && authReady)
  return res.status(200).json(out)
}
