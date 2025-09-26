import Redis from 'ioredis'

const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379')

export async function getCache(key: string): Promise<string | null> {
  return redis.get(key)
}

export async function setCache(key: string, value: string, ttl?: number): Promise<void> {
  if (ttl) {
    await redis.setex(key, ttl, value)
  } else {
    await redis.set(key, value)
  }
}

export async function delCache(key: string): Promise<void> {
  await redis.del(key)
}
