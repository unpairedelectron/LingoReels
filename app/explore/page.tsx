"use client"
import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'

type Item = { id: string; cover?: string; title?: string; hashtags?: string[]; creator?: string; burnin?: string; video: string }

const tabs = ['For You', 'Trending', 'Languages'] as const

export default function ExplorePage() {
  const [items, setItems] = useState<Item[]>([])
  const [tab, setTab] = useState<typeof tabs[number]>('For You')
  const [uiOverride, setUiOverride] = useState<{ glow?: string; buttonRing?: boolean } | null>(null)

  useEffect(() => { fetch('/api/feed').then(r=>r.json()).then(d=> setItems(d.items || [])).catch(()=>{}) }, [])
  useEffect(() => { try { const raw = localStorage.getItem('ui:microflows'); if (raw) setUiOverride(JSON.parse(raw)) } catch {} }, [])

  const filtered = useMemo(() => {
    if (tab === 'For You') return items
    if (tab === 'Trending') return items.slice().reverse()
    if (tab === 'Languages') return items.filter(x => (x.hashtags || []).some(t => /#(hi|en|hindi|english)/i.test(t)))
    return items
  }, [items, tab])

  const ringClass = uiOverride?.buttonRing ? 'focus-visible:ring-2 focus-visible:ring-fuchsia-300/70' : 'focus-visible:ring-2 focus-visible:ring-white/50'
  const glowClass = uiOverride?.glow === 'pro' ? 'shadow-[0_0_24px_6px] shadow-fuchsia-400/30' : 'shadow-glow'

  return (
    <main className="container mx-auto px-6 pt-10 pb-24 text-white">
      <div className="flex items-center gap-2">
        {tabs.map(t => (
          <button key={t} onClick={()=>setTab(t)} className={`px-4 py-1.5 rounded-full text-sm transition ${t===tab? 'bg-white text-black': 'glass'}`}>{t}</button>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {filtered.map((x, i) => (
          <motion.a
            key={x.id}
            href="/reels"
            className={`group relative aspect-[9/16] rounded-xl overflow-hidden border border-white/10 bg-white/5 ${glowClass} focus:outline-none ${ringClass}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: Math.min(i * 0.02, .3) }}
            aria-label={`Open reel ${x.title || x.id}`}
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.98 }}
          >
            {x.cover ? (
              <img src={x.cover} alt={x.title || ''} className="h-full w-full object-cover" />
            ) : (
              <div className="h-full w-full grid place-items-center text-4xl">🎬</div>
            )}
            <div className="absolute inset-x-0 bottom-0 p-2 text-xs bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover:opacity-100 transition">
              <div className="truncate">{x.title || 'Untitled'}</div>
              <div className="text-white/60 truncate">{x.creator}</div>
            </div>
          </motion.a>
        ))}
      </div>
    </main>
  )
}
