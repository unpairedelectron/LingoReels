"use client"
import { motion } from 'framer-motion'
import { useEffect, useState } from 'react'

export function OrbitGallery({ items }: { items: { id: string; cover?: string; title?: string; href?: string }[] }) {
  // Show up to 12 items around a circle with subtle orbital animation
  const radius = 140
  const orbits = items.slice(0, 12)

  // Read UI microflow overrides for pro glow + focus ring tuning
  const [uiOverride, setUiOverride] = useState<{ glow?: string; buttonRing?: boolean } | null>(null)
  useEffect(() => {
    try {
      const raw = localStorage.getItem('ui:microflows')
      if (raw) setUiOverride(JSON.parse(raw))
    } catch {}
  }, [])
  const ringClass = uiOverride?.buttonRing ? 'focus-visible:ring-2 focus-visible:ring-fuchsia-300/70' : 'focus-visible:ring-2 focus-visible:ring-white/60'
  const glowClass = uiOverride?.glow === 'pro' ? 'shadow-[0_0_24px_6px] shadow-fuchsia-400/30' : 'shadow-glow'

  return (
    <div className="relative h-[22rem] w-[22rem] mx-auto">
      <div className="absolute inset-0 rounded-full border border-white/10" />
      {orbits.map((it, i) => {
        const angle = (i / orbits.length) * Math.PI * 2
        const x = Math.cos(angle) * radius
        const y = Math.sin(angle) * radius
        return (
          <motion.a
            key={it.id}
            href={it.href || '/reels'}
            className={`absolute block w-20 h-28 -translate-x-1/2 -translate-y-1/2 rounded-xl overflow-hidden border border-white/10 bg-white/5 ${glowClass} focus:outline-none ${ringClass}`}
            style={{ left: `calc(50% + ${x}px)`, top: `calc(50% + ${y}px)` }}
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.98 }}
            aria-label={`Open reel ${it.title || it.id}`}
          >
            {it.cover ? (
              <img src={it.cover} alt={it.title || ''} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full grid place-items-center text-2xl">🎬</div>
            )}
          </motion.a>
        )
      })}
      {/* Slow orbit spin */}
      <motion.div
        aria-hidden
        className="absolute inset-0"
        animate={{ rotate: 360 }}
        transition={{ duration: 60, ease: 'linear', repeat: Infinity }}
      />
    </div>
  )
}
