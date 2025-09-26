// Simple in-memory token bucket rate limiter per IP and route.
// For serverless, this resets per container; still useful as a safety.

const buckets = new Map<string, { tokens: number; updatedAt: number }>()

export type RateLimitOptions = { windowMs: number; max: number }

export function rateLimit(key: string, opts: RateLimitOptions): { ok: boolean; remaining: number; retryAfterMs?: number } {
  const now = Date.now()
  const id = `${key}`
  const win = opts.windowMs
  const max = Math.max(1, Math.floor(opts.max))
  let b = buckets.get(id)
  if (!b) { b = { tokens: max, updatedAt: now }; buckets.set(id, b) }
  // refill tokens since last update
  const elapsed = now - b.updatedAt
  if (elapsed > 0) {
    const refill = (elapsed / win) * max
    b.tokens = Math.min(max, b.tokens + refill)
    b.updatedAt = now
  }
  if (b.tokens < 1) {
    const retryAfterMs = Math.ceil(((1 - b.tokens) / max) * win)
    return { ok: false, remaining: 0, retryAfterMs }
  }
  b.tokens -= 1
  return { ok: true, remaining: Math.floor(b.tokens) }
}

export function keyFromReq(req: any) {
  const ip = (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').toString().split(',')[0].trim() || 'unknown'
  const path = (req.url || '').split('?')[0]
  return `${ip}:${path}`
}
