import Redis from 'ioredis'

const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379')

export async function rateLimit(identifier: string, limit: number, windowMs: number): Promise<{ allowed: boolean; remaining: number; resetTime: number }> {
  const key = `rate:${identifier}`
  const now = Date.now()
  const windowStart = now - windowMs

  // Use Redis sorted set to track requests
  await redis.zremrangebyscore(key, 0, windowStart)
  const count = await redis.zcard(key)

  if (count >= limit) {
    const oldest = await redis.zrange(key, 0, 0, 'WITHSCORES')
    const resetTime = oldest.length ? parseInt(oldest[1]) + windowMs : now + windowMs
    return { allowed: false, remaining: 0, resetTime }
  }

  await redis.zadd(key, now, `${now}-${Math.random()}`)
  await redis.expire(key, Math.ceil(windowMs / 1000))

  return { allowed: true, remaining: limit - count - 1, resetTime: now + windowMs }
}
