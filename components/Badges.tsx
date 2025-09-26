"use client"
import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { getProgress, listBadges } from '../lib/gamification'

export function Badges({ open, onClose }: { open: boolean; onClose: ()=>void }) {
  const [badges, setBadges] = useState(() => listBadges(getProgress()))

  useEffect(() => {
    if (!open) return
    // refresh on open
    setBadges(listBadges(getProgress()))
  }, [open])

  const tierClasses = (tier: 'bronze'|'silver'|'gold', unlocked: boolean) => {
    const base = 'rounded-xl p-3 border transition relative overflow-hidden'
    const locked = 'opacity-50'
    const tiers: Record<typeof tier, string> = {
      bronze: 'border-amber-400/40',
      silver: 'border-cyan-300/40',
      gold: 'border-yellow-300/40',
    }
    const glow: Record<typeof tier, string> = {
      bronze: 'shadow-[0_0_30px_rgba(245,158,11,.35)]',
      silver: 'shadow-[0_0_30px_rgba(103,232,249,.35)]',
      gold: 'shadow-[0_0_30px_rgba(253,224,71,.45)]',
    }
    return `${base} ${unlocked ? glow[tier] : ''} ${tiers[tier]} ${unlocked ? '' : locked} glass`
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50"
          aria-modal
          role="dialog"
        >
          <div className="absolute inset-0 bg-black/60" onClick={onClose} />
          <motion.div
            initial={{ opacity: 0, y: 20, scale: .98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: .98 }}
            transition={{ duration: 0.22 }}
            className="relative mx-auto mt-16 w-[min(90vw,900px)] glass rounded-glass p-5 text-white"
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="text-lg font-extrabold">Badges</div>
                <div className="text-sm text-white/70">Glow tiers unlock as you engage</div>
              </div>
              <button onClick={onClose} className="rounded-full border border-white/30 px-3 py-1 text-sm hover:bg-white/10">Close</button>
            </div>

            <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {badges.map((b, i) => (
                <motion.div
                  key={b.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(i * 0.03, .3) }}
                  className={tierClasses(b.tier, b.unlocked)}
                >
                  {b.unlocked && (
                    <span aria-hidden className="pointer-events-none absolute -inset-6 opacity-20 blur-3xl"
                      style={{ background: b.tier === 'gold' ? 'radial-gradient(circle at 30% 30%, rgba(253,224,71,.5), transparent 60%)' : b.tier === 'silver' ? 'radial-gradient(circle at 30% 30%, rgba(103,232,249,.5), transparent 60%)' : 'radial-gradient(circle at 30% 30%, rgba(245,158,11,.5), transparent 60%)' }} />
                  )}
                  <div className="h-24 rounded-lg grid place-items-center bg-white/5">
                    <div className="text-3xl">
                      {b.tier === 'gold' ? '🌟' : b.tier === 'silver' ? '✨' : '🏵️'}
                    </div>
                  </div>
                  <div className="mt-2 text-sm font-semibold">{b.title}</div>
                  <div className="text-xs text-white/70">{b.hint}</div>
                </motion.div>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
