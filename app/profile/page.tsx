"use client"
import { useEffect, useState, useRef } from 'react'
import { OrbitGallery } from '../../components/OrbitGallery'
import { getProgress, listBadges } from '../../lib/gamification'
import { Badges } from '../../components/Badges'
import { motion } from 'framer-motion'

export default function ProfilePage() {
  const [items, setItems] = useState<any[]>([])
  const [badgesOpen, setBadgesOpen] = useState(false)
  const [progress, setProgress] = useState(() => getProgress())
  const [badges, setBadges] = useState(() => listBadges(progress))
  const [uiOverride, setUiOverride] = useState<{ glow?: string; buttonRing?: boolean } | null>(null)

  useEffect(() => {
    fetch('/api/feed').then(r=>r.json()).then(d=> setItems(d.items || [])).catch(()=>{})
    // refresh progress/badges on mount
    const p = getProgress()
    setProgress(p)
    setBadges(listBadges(p))
    try {
      const raw = localStorage.getItem('ui:microflows')
      if (raw) setUiOverride(JSON.parse(raw))
    } catch {}
  }, [])

  const ringClass = uiOverride?.buttonRing ? 'focus-visible:ring-2 focus-visible:ring-fuchsia-300/70' : 'focus-visible:ring-2 focus-visible:ring-white/50'
  const glowClass = uiOverride?.glow === 'pro' ? 'shadow-[0_0_24px_6px] shadow-fuchsia-400/30' : 'shadow-glow'

  // ripple for follow
  const [ripples, setRipples] = useState<{ id:number;x:number;y:number }[]>([])
  const followRef = useRef<HTMLButtonElement>(null)
  const spawnRipple = (e: any) => {
    const rect = followRef.current?.getBoundingClientRect()
    if (!rect) return
    const x = (e.clientX || (rect.left + rect.width/2)) - rect.left
    const y = (e.clientY || (rect.top + rect.height/2)) - rect.top
    const id = Date.now()
    setRipples(r => [...r, { id, x, y }])
    setTimeout(() => setRipples(r => r.filter(rp => rp.id !== id)), 600)
  }

  const keyActivate = (e: React.KeyboardEvent, cb: ()=>void) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cb() } }

  return (
    <main className="container mx-auto px-6 pt-10 pb-24 text-white">
      <div className="flex items-center gap-4">
        <div className="relative w-20 h-20 rounded-full overflow-hidden border border-white/20 shadow-glow">
          <img src="/avatar.png" alt="avatar" className="w-full h-full object-cover" />
          <div className="absolute inset-0 rounded-full ring-2 ring-fuchsia-400/60 animate-pulse" />
        </div>
        <div>
          <div className="text-xl font-extrabold">@creator_name</div>
          <div className="text-sm text-white/70">12.3k followers · 420k likes</div>
        </div>
        <div className="ml-auto flex items-center gap-3">
          <motion.button
            ref={followRef}
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            onClick={(e)=>{ spawnRipple(e); try { (navigator as any).vibrate?.(8) } catch {} }}
            className={`relative rounded-full bg-white text-black px-4 py-1.5 focus:outline-none ${ringClass}`}
            aria-label="Follow creator"
            onKeyDown={(e)=> keyActivate(e, ()=> spawnRipple(e))}
          >
            Follow
            <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-full">
              {ripples.map(rp => (
                <span key={rp.id} className="absolute inline-block w-2 h-2 rounded-full bg-fuchsia-400/60"
                  style={{ left: rp.x, top: rp.y, transform: 'translate(-50%,-50%)' }}
                >
                </span>
              ))}
            </span>
          </motion.button>
          <button onClick={()=>setBadgesOpen(true)} className={`rounded-full border border-white/30 px-4 py-1.5 hover:bg-white/10 focus:outline-none ${ringClass}`} aria-label="Open badges">
            Badges
          </button>
        </div>
      </div>

      {/* Progress */}
      <h2 className="mt-8 text-lg font-semibold">Your Progress</h2>
      <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <Stat label="Likes" value={progress.likes} />
        <Stat label="Shares" value={progress.shares} />
        <Stat label="Edits" value={progress.edits} />
        <Stat label="Uploads" value={progress.uploads} />
        <Stat label="Watched" value={progress.watched} />
        <Stat label="Comments" value={progress.comments} />
      </div>

      {/* Badges preview */}
      <h2 className="mt-8 text-lg font-semibold">Badges</h2>
      <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {badges.map(b => (
          <div key={b.id} className={`glass rounded-xl p-3 border ${glowClass} ${b.unlocked? '':'opacity-50'}`}>
            <div className="h-16 rounded-lg grid place-items-center bg-white/5">
              <div className="text-2xl">{b.tier==='gold'?'🌟': b.tier==='silver'?'✨':'🏵️'}</div>
            </div>
            <div className="mt-2 text-sm font-semibold">{b.title}</div>
            <div className="text-xs text-white/70">{b.hint}</div>
          </div>
        ))}
      </div>

      <h2 className="mt-8 text-lg font-semibold">Reels</h2>
      <OrbitGallery items={items.map((x:any)=> ({ id: x.id, cover: x.cover, title: x.title }))} />

      <Badges open={badgesOpen} onClose={()=> setBadgesOpen(false)} />
    </main>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="glass rounded-xl p-3 text-center">
      <div className="text-2xl font-extrabold">{value}</div>
      <div className="text-xs text-white/70">{label}</div>
    </div>
  )
}
