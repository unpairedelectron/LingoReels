"use client"
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import { ReactNode, useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { useSession, signIn, signOut } from 'next-auth/react'
import { SearchBar } from './SearchBar'
import { Badges } from './Badges'
import { Footer } from './Footer'

export function CosmicShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const hideNav = pathname?.startsWith('/reels')
  const [denseParticles, setDenseParticles] = useState(false)
  const [badgesOpen, setBadgesOpen] = useState(false)
  const [flavor, setFlavor] = useState<'consumer'|'black'>('consumer')
  const [health, setHealth] = useState<{ ok: boolean; message?: string; model?: string } | null>(null)
  const reduceMotion = useReducedMotion()
  // Dev UI state
  const isDev = process.env.NODE_ENV !== 'production'
  const [devOpen, setDevOpen] = useState(false)
  const [uiCaps, setUiCaps] = useState<{ microflows?: { longPressMs: number; confettiPieces: number; confettiDurationMs: number; hapticStrength: number; glow: string; buttonRing: boolean } } | null>(null)
  const [uiDraft, setUiDraft] = useState<{ longPressMs: number; confettiPieces: number; confettiDurationMs: number; hapticStrength: number; glow: string; buttonRing: boolean } | null>(null)
  // Route transition tuning (portal-like)
  const [routeMs, setRouteMs] = useState(0.22)
  const { data: session, status } = useSession()

  useEffect(() => {
    try {
      const v = localStorage.getItem('particles:dense')
      if (v) setDenseParticles(v === '1')
    } catch {}
    try {
      const m = document.cookie.match(/(?:^|; )app_flavor=([^;]+)/)
      if (m) setFlavor((decodeURIComponent(m[1]) as 'consumer'|'black') || 'consumer')
    } catch {}
    // Read UI overrides to slightly slow down transitions for more regal feel
    try {
      const raw = localStorage.getItem('ui:microflows')
      if (raw) setRouteMs(0.28)
    } catch {}
  }, [])

  useEffect(() => {
    try { localStorage.setItem('particles:dense', denseParticles ? '1' : '0') } catch {}
  }, [denseParticles])

  useEffect(() => {
    // Health check once on load
    fetch('/api/health').then(r => r.json()).then((j) => {
      if (!j?.ok) setHealth({ ok: false, message: j?.message || j?.error || 'Service degraded', model: j?.model })
      else setHealth({ ok: true, model: j?.model })
    }).catch(() => setHealth({ ok: false, message: 'Health endpoint unreachable' }))
  }, [])

  useEffect(() => {
    // Load flavor capabilities (including UI microflow knobs)
    fetch('/api/flavor').then(r=>r.json()).then(j => {
      if (j?.capabilities?.ui) {
        setUiCaps(j.capabilities.ui)
        const mf = j.capabilities.ui.microflows
        if (mf) setUiDraft({ ...mf })
      }
    }).catch(()=>{})
  }, [flavor])

  const applyUiDraft = () => {
    if (!uiDraft) return
    try {
      localStorage.setItem('ui:microflows', JSON.stringify(uiDraft))
      // Optional: small visual hint
      setDevOpen(false)
      // Slow down transitions a touch when overrides enabled
      setRouteMs(0.28)
    } catch {}
  }

  const resetUiOverride = () => {
    try { localStorage.removeItem('ui:microflows') } catch {}
    if (uiCaps?.microflows) setUiDraft({ ...uiCaps.microflows })
    // Reset transition timing
    setRouteMs(0.22)
  }

  return (
    <div className="relative min-h-[100svh] cosmic-bg text-white">
      {/* Cosmic particles shimmer */}
      <div aria-hidden className="pointer-events-none absolute inset-0 particles" />
      {denseParticles && (
        <div aria-hidden className="pointer-events-none absolute inset-0 particles-extra">
          <span />
          <span />
          <span />
        </div>
      )}

      {/* Corner glows */}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute -top-24 -left-24 h-96 w-96 rounded-full bg-fuchsia-600/30 blur-3xl"
        animate={reduceMotion ? undefined : { y: [0, -18, 0] }}
        transition={reduceMotion ? undefined : { duration: 16, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        aria-hidden
        className="pointer-events-none absolute -bottom-24 -right-24 h-[28rem] w-[28rem] rounded-full bg-indigo-600/25 blur-3xl"
        animate={reduceMotion ? undefined : { y: [0, 18, 0] }}
        transition={reduceMotion ? undefined : { duration: 18, repeat: Infinity, ease: 'easeInOut' }}
      />

      {/* Glass navbar */}
      {!hideNav && (
        <header className="sticky top-0 z-20">
          <div className="mx-auto max-w-6xl px-6 py-4">
            <nav className="glass rounded-glass px-4 py-2 flex items-center justify-between gap-4">
              <a href="/" className="font-extrabold tracking-tight text-lg whitespace-nowrap">Lingo<span className="text-fuchsia-400">Reels</span></a>
              <SearchBar />
              <div className="flex items-center gap-3 text-sm">
                <a className="opacity-90 hover:opacity-100" href="/reels">Reels</a>
                {session && <a className="opacity-90 hover:opacity-100" href="/upload">Upload</a>}
                <a className="opacity-90 hover:opacity-100" href="/explore">Explore</a>
                <a className="opacity-90 hover:opacity-100" href="/profile">Profile</a>
                {/* Auth controls */}
                {status === 'loading' && <span className="text-white/60">…</span>}
                {status !== 'loading' && !session && (
                  <button onClick={()=> signIn()} className="rounded-full bg-white/10 hover:bg-white/20 px-3 py-1">Login</button>
                )}
                {session && (
                  <button onClick={()=> signOut({ callbackUrl: '/' })} className="rounded-full bg-white/10 hover:bg-white/20 px-3 py-1">Logout</button>
                )}
                <motion.button
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => setDenseParticles(v => !v)}
                  className="ml-1 rounded-full border border-white/30 px-3 py-1 leading-none flex items-center gap-2 hover:bg-white/10"
                  title="Toggle particle density"
                >
                  <span>{denseParticles ? '✨ Dense' : '⋯ Lite'}</span>
                </motion.button>
                <select
                  value={flavor}
                  onChange={async (e) => {
                    const f = e.target.value as 'consumer'|'black'
                    setFlavor(f)
                    try {
                      await fetch('/api/flavor', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ flavor: f }) })
                    } catch {}
                    // Reload capabilities after flavor change
                    try {
                      const j = await fetch('/api/flavor').then(r=>r.json())
                      if (j?.capabilities?.ui) {
                        setUiCaps(j.capabilities.ui)
                        const mf = j.capabilities.ui.microflows
                        if (mf) setUiDraft({ ...mf })
                      }
                    } catch {}
                  }}
                  className="rounded-full border border-white/30 bg-transparent px-2 py-1"
                  title="Switch app flavor"
                >
                  <option value="consumer">LingoReels</option>
                  <option value="black">LingoReels Black</option>
                </select>
                <motion.button
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => setBadgesOpen(true)}
                  className="rounded-full bg-white text-black px-3 py-1 leading-none"
                  title="View badges"
                >
                  Badges
                </motion.button>
                {isDev && (
                  <motion.button
                    whileHover={{ scale: 1.04 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={()=> setDevOpen(true)}
                    className="rounded-full border border-white/30 px-3 py-1 leading-none hover:bg-white/10"
                    title="Dev: UI tuning"
                  >
                    Dev UI
                  </motion.button>
                )}
              </div>
            </nav>
            {/* Health banner */}
            {health && !health.ok && (
              <div className="mt-3 glass rounded-glass px-3 py-2 text-xs border border-rose-300/40 bg-gradient-to-r from-rose-500/15 to-fuchsia-500/10">
                <span className="text-rose-300">Health:</span> {health.message || 'Service issues detected'}. <a className="underline" href="/api/health" target="_blank" rel="noreferrer">Details</a>
              </div>
            )}
          </div>
        </header>
      )}

      {/* Portal-like page transitions */}
      <AnimatePresence mode="wait">
        <motion.div
          key={pathname}
          initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
          animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
          exit={reduceMotion ? { opacity: 1 } : { opacity: 0, y: -8 }}
          transition={reduceMotion ? { duration: 0 } : { duration: routeMs, ease: 'easeOut' }}
        >
          {children}
        </motion.div>
      </AnimatePresence>

      <Badges open={badgesOpen} onClose={()=> setBadgesOpen(false)} />
      {!hideNav && <Footer />}

      {/* Dev-only UI tuning panel */}
      {isDev && devOpen && uiDraft && (
        <div className="fixed inset-0 z-40">
          <div className="absolute inset-0 bg-black/60" onClick={()=> setDevOpen(false)} />
          <div className="absolute right-6 top-20 w-[320px] glass rounded-glass border border-white/20 p-4 bg-gradient-to-b from-white/10 to-white/5">
            <div className="flex items-center justify-between">
              <div className="font-semibold text-sm">Dev: UI microflows</div>
              <button className="text-sm opacity-70 hover:opacity-100" onClick={()=> setDevOpen(false)}>✕</button>
            </div>
            <div className="mt-3 space-y-3 text-sm">
              <Field label="Long press (ms)">
                <input type="number" value={uiDraft.longPressMs} onChange={(e)=> setUiDraft({ ...uiDraft, longPressMs: Number(e.target.value) })} className="w-full rounded bg-white/10 px-2 py-1 border border-white/20" />
              </Field>
              <Field label="Confetti pieces">
                <input type="number" value={uiDraft.confettiPieces} onChange={(e)=> setUiDraft({ ...uiDraft, confettiPieces: Number(e.target.value) })} className="w-full rounded bg-white/10 px-2 py-1 border border-white/20" />
              </Field>
              <Field label="Confetti duration (ms)">
                <input type="number" value={uiDraft.confettiDurationMs} onChange={(e)=> setUiDraft({ ...uiDraft, confettiDurationMs: Number(e.target.value) })} className="w-full rounded bg-white/10 px-2 py-1 border border-white/20" />
              </Field>
              <Field label="Haptic strength">
                <input type="number" value={uiDraft.hapticStrength} onChange={(e)=> setUiDraft({ ...uiDraft, hapticStrength: Number(e.target.value) })} className="w-full rounded bg-white/10 px-2 py-1 border border-white/20" />
              </Field>
              <Field label="Glow">
                <select value={uiDraft.glow} onChange={(e)=> setUiDraft({ ...uiDraft, glow: e.target.value })} className="w-full rounded bg-white/10 px-2 py-1 border border-white/20">
                  <option value="normal">normal</option>
                  <option value="pro">pro</option>
                </select>
              </Field>
              <Field label="Button ring">
                <input type="checkbox" checked={uiDraft.buttonRing} onChange={(e)=> setUiDraft({ ...uiDraft, buttonRing: e.target.checked })} />
              </Field>
            </div>
            <div className="mt-4 flex gap-2 text-sm">
              <button className="rounded-full bg-white text-black px-3 py-1" onClick={applyUiDraft}>Apply</button>
              <button className="rounded-full border border-white/30 px-3 py-1" onClick={resetUiOverride}>Reset</button>
            </div>
            <p className="mt-2 text-xs text-white/60">Apply stores to localStorage. Reels will read overrides automatically.</p>
          </div>
        </div>
      )}
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <div className="text-[11px] uppercase tracking-wider text-white/60 mb-1">{label}</div>
      {children}
    </label>
  )
}
