import { NextResponse } from 'next/server'
import { revalidatePath, revalidateTag } from 'next/cache'
import { createHmac, timingSafeEqual } from 'crypto'
import { z } from 'zod'
import { rateLimit } from '../../../lib/rateLimit'
import * as Sentry from '@sentry/nextjs'

export const runtime = 'nodejs'

const revalidateSchema = z.object({
  path: z.string().min(1).max(500), // reasonable limits
  tag: z.string().max(100).nullable(),
  sig: z.string().nullable(),
  ts: z.string().nullable(),
  secret: z.string().nullable(), // legacy
})

function verifyHmac(path: string, tag: string | null, ts: string | null, sig: string | null, secret: string): { ok: boolean; reason?: string } {
  if (!sig || !ts) return { ok: false, reason: 'missing_sig_or_ts' }
  const now = Date.now()
  const tsNum = Number(ts)
  if (!Number.isFinite(tsNum)) return { ok: false, reason: 'bad_ts' }
  if (Math.abs(now - tsNum) > 5 * 60 * 1000) return { ok: false, reason: 'ts_skew' }
  const msg = `${path}|${tag || ''}|${ts}`
  const expect = createHmac('sha256', secret).update(msg).digest('hex')
  try {
    const a = Buffer.from(expect)
    const b = Buffer.from(sig)
    if (a.length !== b.length) return { ok: false, reason: 'len_mismatch' }
    return { ok: timingSafeEqual(a, b) }
  } catch {
    return { ok: false, reason: 'cmp_error' }
  }
}

// Secure on-demand revalidation for App Router.
export async function POST(req: Request) {
  // Rate limiting: 10 revalidations per minute per IP
  const ip = req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || 'unknown'
  const rateLimitResult = await rateLimit(`revalidate:${ip}`, 10, 60 * 1000)
  if (!rateLimitResult.allowed) {
    return NextResponse.json({ error: 'Rate limit exceeded', resetTime: rateLimitResult.resetTime }, { status: 429 })
  }

  const { searchParams } = new URL(req.url)
  const path = searchParams.get('path') || '/'
  const tag = searchParams.get('tag')
  const sig = req.headers.get('x-signature') || searchParams.get('sig')
  const ts = req.headers.get('x-timestamp') || searchParams.get('ts')
  const legacySecret = searchParams.get('secret') || req.headers.get('x-revalidate-secret')

  // Validate inputs
  const validation = revalidateSchema.safeParse({
    path,
    tag: tag ?? null,
    sig: sig ?? null,
    ts: ts ?? null,
    secret: legacySecret ?? null,
  })
  if (!validation.success) {
    return NextResponse.json({ message: 'Invalid input', errors: validation.error.errors }, { status: 400 })
  }

  const { path: validPath, tag: validTag } = validation.data

  // Preferred: HMAC validation
  const hmacSecret = process.env.REVALIDATE_HMAC_SECRET || process.env.REVALIDATE_SECRET || ''
  const signature = req.headers.get('x-signature') || searchParams.get('sig')
  const timestamp = req.headers.get('x-timestamp') || searchParams.get('ts')

  if (hmacSecret) {
    const v = verifyHmac(validPath, validTag, timestamp, signature, hmacSecret)
    if (!v.ok) {
      // Fallback legacy secret if provided
      const legacy = searchParams.get('secret') || req.headers.get('x-revalidate-secret')
      if (!legacy || legacy !== (process.env.REVALIDATE_SECRET || '')) {
        return NextResponse.json({ message: 'Unauthorized', reason: v.reason || 'bad_signature' }, { status: 401 })
      }
    }
  } else {
    // Legacy secret-only flow
    const legacy = searchParams.get('secret') || req.headers.get('x-revalidate-secret')
    if (!process.env.REVALIDATE_SECRET || legacy !== process.env.REVALIDATE_SECRET) {
      return NextResponse.json({ message: 'Invalid secret' }, { status: 401 })
    }
  }

  try {
    revalidatePath(validPath)
    if (validTag) revalidateTag(validTag)
    return NextResponse.json({ revalidated: true, path: validPath, tag: validTag || undefined })
  } catch (e: any) {
    Sentry.captureException(e) // Capture the error with Sentry
    return NextResponse.json({ message: 'Error revalidating', error: e.message }, { status: 500 })
  }
}
