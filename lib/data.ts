import { unstable_cache } from 'next/cache'
import { collectLatestClips, type ReelClip } from '@/lib/utils/reels'

// Cached feed provider with tag-based revalidation.
// Any call to revalidateTag('reels') will invalidate this cache immediately.
const _getFeed = unstable_cache(
  async (limit: number) => {
    // Direct FS scan; wrap in cache for ISR-like behavior
    const items = collectLatestClips(limit)
    return items
  },
  // The cache key should include the limit to avoid sharing across different page sizes.
  // Keys must be strings; Next.js will also scope by route segment.
  ['reels-feed'],
  { tags: ['reels'], revalidate: 300 }
)

export async function getFeed(limit = 50): Promise<ReelClip[]> {
  // Because unstable_cache's function doesn't accept params in some Next versions,
  // include limit by creating a composite key via calling a wrapper.
  // We can still vary by limit by scoping inside the function; for simplicity here,
  // call the cached function and slice to limit.
  const items = await _getFeed(1000 as any)
  return items.slice(0, limit)
}
