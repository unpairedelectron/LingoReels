import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { slugToId, loadClip } from '@/lib/utils/reels'
import ReelDetailClient from '@/components/reels/ReelDetailClient'

export const runtime = 'nodejs'

// Accept any to avoid mismatch with evolving Next.js internal PageProps typing (params may be wrapped in Promise internally).
export default async function ReelDetail(props: any) {
  const params = await props.params // works whether params is plain object or a Promise
  const id = slugToId(params.slug)
  const clip = loadClip(id)
  if (!clip) return notFound()
  // Ensure serializable (Date -> ISO string)
  const serializable = { ...clip, mtime: clip.mtime ? clip.mtime.toISOString() : undefined }
  return (
    <main className="relative min-h-[100svh] flex flex-col items-center justify-center py-10">
      <ReelDetailClient clip={serializable} slug={params.slug} />
    </main>
  )
}

export async function generateMetadata(props: any): Promise<Metadata> {
  const params = await props.params
  const id = slugToId(params.slug)
  const clip = loadClip(id)
  if (!clip) return { title: 'Reel Not Found • LingoReels' }
  const base = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'
  const url = `${base}/reels/${params.slug}`
  const title = `${clip.title} • LingoReels`
  const description = 'Watch AI-generated bilingual reel on LingoReels'
  const images = clip.cover ? [clip.cover] : ['/og.png']
  const languages = ['en'].concat(clip.altLangs || [])
  const alternates: any = { canonical: url }
  if (languages.length > 1) {
    alternates.languages = Object.fromEntries(languages.map((l: string) => [l, `${url}?lang=${l}`]))
  }
  return {
    title,
    description,
    alternates,
    openGraph: { title, description, url, siteName: 'LingoReels', type: 'video.other', images },
    twitter: { card: 'player', title, description, images },
  }
}
