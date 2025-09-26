import { getFeed } from '@/lib/data'
import HomeHeroClient from '@/components/HomeHeroClient'

export const runtime = 'nodejs'
export const revalidate = 300

export default async function HomePage() {
  // Server-side fetch with tag-based caching via getFeed
  const items = await getFeed(3)
  const hero = items.map(i => ({ id: i.id, video: i.burnin || i.video, burnin: i.burnin, title: i.title }))
  return <HomeHeroClient items={hero as any} />
}
