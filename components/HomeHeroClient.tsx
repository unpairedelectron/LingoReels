"use client"
import { useMemo } from 'react'
import { motion } from 'framer-motion'

export type HeroItem = { id: string; video: string; burnin?: string; title?: string }

export default function HomeHeroClient({ items }: { items: HeroItem[] }) {
  const cards = useMemo(() => (items && items.length ? items.slice(0, 3) : [null, null, null] as any[]), [items])
  return (
    <main className="relative min-h-[100svh] overflow-hidden">
      <section className="relative z-10 container mx-auto px-6 grid lg:grid-cols-2 gap-10 items-center pt-16">
        <div className="space-y-6">
          <h1 className="text-4xl sm:text-5xl font-extrabold leading-tight">
            Turn long videos into viral <span className="bg-gradient-to-r from-fuchsia-400 via-pink-400 to-indigo-400 bg-clip-text text-transparent">bilingual reels</span>
          </h1>
          <p className="text-white/80 max-w-prose">
            Upload once. Get 3–5 swipeable clips with English + Hindi subtitles, share-ready captions, and gorgeous burn‑in.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <motion.a whileHover={{ scale: 1.04 }} whileTap={{ scale: .98 }} href="/upload" className="rounded-full bg-white text-black px-5 py-2.5 font-medium hover:opacity-90">Upload Now</motion.a>
            <motion.a whileHover={{ scale: 1.04 }} whileTap={{ scale: .98 }} href="/reels" className="rounded-full border border-white/30 px-5 py-2.5 font-medium hover:bg-white/10">View Reels</motion.a>
          </div>
          <ul className="mt-4 grid grid-cols-2 gap-3 text-sm text-white/70 max-w-md">
            <li className="flex items-center gap-2">💫 Auto-clipping (20–35s)</li>
            <li className="flex items-center gap-2">📝 Whisper transcription</li>
            <li className="flex items-center gap-2">🌐 GPT‑4o‑mini Hindi</li>
            <li className="flex items-center gap-2">🔥 Subtitle burn‑in</li>
          </ul>
        </div>

        {/* Floating preview stack */}
        <div className="relative h-[32rem] grid place-items-center">
          <div className="absolute inset-0 grid place-items-center">
            {cards.map((c, i) => (
              <PhoneFrame key={i} index={i} src={c ? (c.burnin ?? c.video) : undefined} title={c?.title} />
            ))}
          </div>
        </div>
      </section>

      <footer className="relative z-10 container mx-auto px-6 py-12 text-xs text-white/60">
        Built with Next.js • Tailwind • ffmpeg • Whisper • GPT‑4o‑mini
      </footer>

      {/* Soft cosmic background */}
      <CosmicBg />
    </main>
  )
}

function PhoneFrame({ index, src, title }: { index: number; src?: string; title?: string }) {
  const rotations = [-10, 6, 18]
  const delays = [0, 0.6, 1.2]
  const z = [30, 20, 10]
  return (
    <motion.div
      className="relative rounded-[2rem] border border-white/10 bg-white/5 shadow-2xl overflow-hidden"
      style={{ width: 240, height: 420, zIndex: z[index % z.length] }}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0, rotate: rotations[index % rotations.length] }}
      transition={{ duration: .8, delay: delays[index % delays.length] }}
    >
      {src ? (
        <video
          src={src}
          className="absolute inset-0 h-full w-full object-cover"
          autoPlay
          muted
          loop
          playsInline
        />
      ) : (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_30%,rgba(255,255,255,.25),transparent_40%),radial-gradient(circle_at_70%_70%,rgba(255,0,128,.25),transparent_45%)] animate-pulse" />
      )}
      <div className="absolute bottom-0 left-0 right-0 p-3 text-xs bg-gradient-to-t from-black/60 to-transparent">
        <div className="truncate">{title || 'Your reel title'}</div>
      </div>
    </motion.div>
  )
}

function CosmicBg() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <div className="absolute -top-32 -left-20 h-80 w-80 rounded-full bg-fuchsia-500/20 blur-3xl" />
      <div className="absolute -bottom-20 -right-10 h-72 w-72 rounded-full bg-indigo-500/20 blur-3xl" />
      <div className="absolute left-1/3 top-1/4 h-64 w-64 rounded-full bg-emerald-400/10 blur-3xl" />
    </div>
  )
}
