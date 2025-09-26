"use client"
import React from 'react'
import { motion } from 'framer-motion'
import { VideoPlayer } from '@/components/VideoPlayer'

// Separate client component to avoid dynamic import inside server component & allow edge/node flexibility.
// Receives a serializable clip object from the server.

interface Props { clip: any; slug: string }

export default function ReelDetailClient({ clip, slug }: Props) {
  return (
    <div className="w-full max-w-sm">
      <div className="relative">
        <VideoPlayer
          src={clip.hls || clip.video}
          autoPlay
          muted
          loop
          playsInline
          className="w-full aspect-[9/16] object-cover rounded-3xl overflow-hidden shadow-[0_0_40px_-5px_rgba(168,85,247,0.5)] bg-black"
          tracks={[
            clip.enSrt ? { src: clip.enSrt, srcLang: 'en', label: 'English', default: true } : undefined,
            clip.hiSrt ? { src: clip.hiSrt, srcLang: 'hi', label: 'Hindi' } : undefined,
          ].filter(Boolean) as any}
        />
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15, duration: 0.5, ease: 'easeOut' }}
          className="absolute -top-8 left-1/2 -translate-x-1/2 text-xs uppercase tracking-widest text-fuchsia-300/80"
        >
          Reel Detail
        </motion.div>
      </div>
      <h1 className="mt-4 text-lg font-semibold text-center bg-clip-text text-transparent bg-gradient-to-r from-fuchsia-400 via-indigo-300 to-emerald-300">
        {clip.title}
      </h1>
      <VideoJsonLdClient clip={clip} slug={slug} />
    </div>
  )
}

function VideoJsonLdClient({ clip, slug }: { clip: any; slug: string }) {
  const base = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'
  const url = `${base}/reels/${slug}`
  const isoDur = clip.durationSec ? `PT${Math.round(clip.durationSec)}S` : undefined
  const altAudio = (clip.altLangs || []).map((l:string) => ({ '@type': 'MediaObject', encodingFormat: 'video/mp4', inLanguage: l, contentUrl: clip.altHls?.[l] || clip.hls }))
  const keywords = Array.isArray(clip.keywords) ? Array.from(new Set(clip.keywords)).join(', ') : undefined
  const data = {
    '@context': 'https://schema.org',
    '@type': 'VideoObject',
    name: clip.title,
    description: 'AI-generated bilingual short video',
    thumbnailUrl: clip.cover ? [clip.cover] : [`${base}/og.png`],
    uploadDate: new Date(clip.mtime || Date.now()).toISOString(),
    contentUrl: clip.video,
    embedUrl: url,
    inLanguage: 'en',
    duration: isoDur,
    keywords,
    transcript: clip.transcript || undefined,
    width: 1080,
    height: 1920,
    potentialAction: { '@type': 'WatchAction', target: url },
    associatedMedia: altAudio.length ? altAudio : undefined,
  }
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }} />
}
