"use client"
import { useEffect, useState, useRef } from 'react'
import { updateMetadata } from '../../lib/metadata'
import { Comments } from '../../components/Comments'
import { motion, useReducedMotion } from 'framer-motion'
import { addEvent } from '../../lib/gamification'
import { HashtagAssistant } from '../../components/HashtagAssistant'
import VideoPlayer from '../../components/VideoPlayer'

type FeedItem = {
  id: string;
  video: string;
  burnin?: string;
  enSrt?: string;
  hiSrt?: string;
  title?: string;
  creator?: string;
  hashtags?: string[];
  cover?: string;
  // New: alternate audio per-language HLS manifests (e.g., { hi: "/.../clip.hi.m3u8" })
  altHls?: Record<string, string>;
}

export default function ReelsPage() {
  const [items, setItems] = useState<FeedItem[]>([])
  const [idx, setIdx] = useState(0)
  const containerRef = useRef<HTMLDivElement>(null)
  const touch = useRef<{y:number|null}>({ y: null })
  const [toast, setToast] = useState<string|null>(null)
  const [commentsOpen, setCommentsOpen] = useState(false)
  // Flavor gating for micro-flows
  const [flavor, setFlavor] = useState<'consumer'|'black'>('consumer')
  const [uiCaps, setUiCaps] = useState<{ microflows?: { longPressMs: number; confettiPieces: number; confettiDurationMs: number; hapticStrength: number; glow: string; buttonRing: boolean } } | null>(null)
  // New: Dev override for UI microflows (from CosmicShell Dev UI panel)
  const [uiOverride, setUiOverride] = useState<{ longPressMs: number; confettiPieces: number; confettiDurationMs: number; hapticStrength: number; glow: string; buttonRing: boolean } | null>(null)
  // Live job status pill
  const [jobInfo, setJobInfo] = useState<{ id: string; status: 'queued'|'running'|'done'|'error'; percent?: number; logTail?: string } | null>(null)
  const sseRef = useRef<EventSource | null>(null)

  const pushToast = (msg: string) => {
    setToast(msg)
    window.clearTimeout((pushToast as any)._t)
    ;(pushToast as any)._t = window.setTimeout(() => setToast(null), 1600)
  }

  useEffect(() => { fetch('/api/feed').then(r => r.json()).then(d => setItems(d.items || [])) }, [])

  useEffect(() => { fetch('/api/flavor').then(r=>r.json()).then(j=>{ if (j?.flavor) setFlavor(j.flavor); if (j?.capabilities?.ui) setUiCaps(j.capabilities.ui) }).catch(()=>{}) }, [])

  // New: read localStorage UI overrides and react to changes across tabs
  useEffect(() => {
    try {
      const raw = localStorage.getItem('ui:microflows')
      if (raw) setUiOverride(JSON.parse(raw))
    } catch {}
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'ui:microflows') {
        try { setUiOverride(e.newValue ? JSON.parse(e.newValue) : null) } catch {}
      }
      if (e.key === 'job:lastStatus' && e.newValue) {
        try { const v = JSON.parse(e.newValue); if (v?.status) setJobInfo(v) } catch {}
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  // Prefer SSE for last job; fall back to localStorage polling as backup
  useEffect(() => {
    const last = localStorage.getItem('job:last')
    const dismissed = localStorage.getItem('job:dismissed')
    if (!last || last === dismissed) return
    // seed initial state from cache
    try {
      const raw = localStorage.getItem('job:lastStatus')
      if (raw) {
        const v = JSON.parse(raw)
        if (v?.id === last) setJobInfo(v)
      }
    } catch {}
    // open stream
    try { sseRef.current?.close() } catch {}
    sseRef.current = null
    try {
      const es = new EventSource(`/api/job/stream?id=${encodeURIComponent(last)}`)
      sseRef.current = es
      es.onmessage = (e) => {
        try {
          const data = JSON.parse(e.data)
          if (!data || data.id !== last) return
          setJobInfo(data)
          try { localStorage.setItem('job:lastStatus', JSON.stringify(data)) } catch {}
          if (data.status === 'done' || data.status === 'error') {
            try { es.close() } catch {}
            sseRef.current = null
          }
        } catch {}
      }
      es.onerror = () => { try { es.close() } catch {}; sseRef.current = null }
    } catch { sseRef.current = null }
    return () => { try { sseRef.current?.close() } catch {}; sseRef.current = null }
  }, [])

  // Also poll localStorage for job status while on Reels, in case same tab
  useEffect(() => {
    let t: number | null = null
    const tick = () => {
      try {
        const raw = localStorage.getItem('job:lastStatus')
        if (raw) {
          const v = JSON.parse(raw)
          if (v?.status) setJobInfo(v)
        }
      } catch {}
      t = window.setTimeout(tick, 1500)
    }
    tick()
    return () => { if (t) window.clearTimeout(t) }
  }, [])

  // Swipe gestures
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const onTouchStart = (e: TouchEvent) => { touch.current.y = e.touches[0]?.clientY ?? null }
    const onTouchEnd = (e: TouchEvent) => {
      if (touch.current.y == null) return
      const dy = (e.changedTouches[0]?.clientY ?? touch.current.y) - touch.current.y
      if (dy < -40) setIdx(i => Math.min(i+1, items.length-1))
      if (dy > 40) setIdx(i => Math.max(i-1, 0))
      touch.current.y = null
    }
    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchend', onTouchEnd)
    return () => {
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchend', onTouchEnd)
    }
  }, [items.length])

  // Auto-pause videos not in view
  useEffect(() => {
    const handler = () => {
      const nodes = containerRef.current?.querySelectorAll('video') || []
      nodes.forEach((v) => {
        const rect = v.getBoundingClientRect()
        const inView = rect.top < window.innerHeight*0.7 && rect.bottom > window.innerHeight*0.3
        if (inView) v.play().catch(()=>{})
        else v.pause()
      })
    }
    handler();
    window.addEventListener('scroll', handler)
    return () => window.removeEventListener('scroll', handler)
  }, [])

  // Keyboard navigation (Up/Down)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') setIdx(i => Math.min(i+1, items.length-1))
      if (e.key === 'ArrowUp') setIdx(i => Math.max(i-1, 0))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [items.length])

  useEffect(() => {
    const node = document.getElementById(`reel-${idx}`)
    node?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [idx])

  return (
    <main className="fixed inset-0 bg-black text:white text-white">
      {/* Cross-page job status pill */}
      {jobInfo && (jobInfo.status === 'queued' || jobInfo.status === 'running') && (
        <div className="absolute left-1/2 -translate-x-1/2 top-4 z-30 text-center">
          <JobPill status={jobInfo.status} percent={typeof jobInfo.percent==='number'? jobInfo.percent : undefined} logTail={jobInfo.logTail} />
          {jobInfo.logTail && (
            <pre className="mt-2 max-h-24 w-[86vw] sm:w-[560px] overflow-auto whitespace-pre-wrap text-[11px] leading-snug text-white/75 glass rounded-glass border border-white/10 px-3 py-2 mx-auto" aria-label="Job logs tail">
              {jobInfo.logTail}
            </pre>
          )}
        </div>
      )}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 text-sm opacity-80 glass rounded-full px-3 py-1">Use Arrow Up/Down • Tap to Play/Pause • Swipe</div>
      <div ref={containerRef} className="h-full w-full snap-y snap-mandatory overflow-y-scroll">
        {items.map((it, i) => (
          <ReelCard
            key={it.id}
            id={`reel-${i}`}
            item={it}
            active={i===idx}
            onClick={()=>setIdx(i)}
            index={i}
            total={items.length}
            onMetaUpdate={(patch) => setItems(prev => prev.map((x, j) => j===i ? { ...x, ...patch } : x))}
            pushToast={pushToast}
            onOpenComments={()=> setCommentsOpen(true)}
            flavor={flavor}
            uiCaps={uiCaps || undefined}
            uiOverride={uiOverride || undefined}
          />
        ))}
        {!items.length && (
          <div className="h-[100svh] grid place-items-center text-center px-6">
            <p className="opacity-70">No clips yet. Process a video to see your feed here.</p>
          </div>
        )}
      </div>

      <Comments open={commentsOpen} onClose={()=> setCommentsOpen(false)} />

      {/* Progress dots */}
      {items.length > 1 && (
        <div className="absolute right-3 top-1/2 -translate-y-1/2 flex flex-col gap-2">
          {items.map((_, i) => (
            <span key={i} className={`block w-1.5 rounded-full transition ${i===idx? 'h-8 bg-white shadow-glow': 'h-2 bg-white/40'}`} />
          ))}
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 bg-white text-black text-sm px-4 py-2 rounded-full shadow-neon">
          {toast}
        </div>
      )}
    </main>
  )
}

function ReelCard({ id, item, active, onClick, index, total, onMetaUpdate, pushToast, onOpenComments, flavor, uiCaps, uiOverride }: { id: string; item: FeedItem; active: boolean; onClick: ()=>void; index:number; total:number; onMetaUpdate: (p: Partial<FeedItem>)=>void; pushToast: (m: string)=>void; onOpenComments: ()=>void; flavor: 'consumer'|'black'; uiCaps?: { microflows?: { longPressMs: number; confettiPieces: number; confettiDurationMs: number; hapticStrength: number; glow: string; buttonRing: boolean } }; uiOverride?: { longPressMs: number; confettiPieces: number; confettiDurationMs: number; hapticStrength: number; glow: string; buttonRing: boolean } }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [muted, setMuted] = useState(true)
  const [lang, setLang] = useState<'en'|'hi'|'off'>('en')
  // New: audio language for dubbing ("base" = original)
  const [audioLang, setAudioLang] = useState<'base' | string>('base')
  const [liked, setLiked] = useState(false)
  const [showHeart, setShowHeart] = useState(false)
  const [preferBurnIn, setPreferBurnIn] = useState<boolean>(true)
  const [editing, setEditing] = useState(false)
  const [titleEdit, setTitleEdit] = useState(item.title || '')
  const [tagsEdit, setTagsEdit] = useState((item.hashtags || ['#lingoreels','#hindi','#english']).join(' '))
  const [creatorEdit, setCreatorEdit] = useState(item.creator || '')
  const [subStyle, setSubStyle] = useState<'clean'|'shadow'|'box'|'neon'>('shadow')
  const [coverOpen, setCoverOpen] = useState(false)
  // Micro-flows: copied pill + confetti
  const [copiedPill, setCopiedPill] = useState<string|null>(null)
  const [copiedPos, setCopiedPos] = useState<{x:number,y:number}|null>(null)
  const [confetti, setConfetti] = useState(false)
  const [confettiOrigin, setConfettiOrigin] = useState<{x:number,y:number}|null>(null)

  // Merge defaults -> server caps -> local overrides
  const defaults = {
    longPressMs: flavor === 'black' ? 450 : 580,
    confettiPieces: flavor === 'black' ? 26 : 12,
    confettiDurationMs: flavor === 'black' ? 1100 : 800,
    hapticStrength: flavor === 'black' ? 16 : 10,
    glow: (flavor === 'black' ? 'pro' : 'normal') as 'pro'|'normal',
    buttonRing: flavor === 'black',
  }
  const knobs = { ...defaults, ...(uiCaps?.microflows || {}), ...(uiOverride || {}) }
  const LONG_MS = knobs.longPressMs
  const HAPTIC = knobs.hapticStrength
  const PIECES = knobs.confettiPieces
  const DURATION_MS = knobs.confettiDurationMs
  const PRO = flavor === 'black'

  const hasExternalSubs = !preferBurnIn && (item.enSrt || item.hiSrt)
  // Prefer burn-in; otherwise, if an alternate dubbed HLS is chosen, use it; else default HLS or MP4
  const availableAlt = Object.keys((item as any).altHls || {})
  const usingAlt = !preferBurnIn && audioLang !== 'base' && (item as any).altHls && (item as any).altHls[audioLang]
  const src = preferBurnIn && item.burnin ? (item as any).burninHls || item.burnin
    : usingAlt ? (item as any).altHls[audioLang]
    : (item as any).hls || item.video
  const videoCueClass = hasExternalSubs && lang !== 'off' ? (subStyle === 'clean' ? 'cue-clean' : subStyle === 'box' ? 'cue-box' : subStyle === 'neon' ? 'cue-neon' : 'cue-shadow') : ''

  // Reset audio selection when clip changes
  useEffect(() => { setAudioLang('base') }, [item.id])

  useEffect(() => { const v = videoRef.current; if (!v) return; v.load() }, [preferBurnIn])

  const burst = (e?: any) => {
    if (e?.currentTarget) {
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
      setConfettiOrigin({ x: r.left + r.width/2, y: r.top + r.height/2 })
    } else {
      setConfettiOrigin(null)
    }
    setConfetti(true); window.setTimeout(()=> setConfetti(false), DURATION_MS)
  }
  const showCopied = (msg = 'Copied!', e?: any) => {
    if (e?.currentTarget) {
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
      setCopiedPos({ x: r.left + r.width + 8, y: r.top })
    } else { setCopiedPos(null) }
    setCopiedPill(msg); window.setTimeout(()=> { setCopiedPill(null); setCopiedPos(null) }, 1200)
  }

  // Double tap like
  useEffect(() => {
    let lastTap = 0
    const handler = () => {
      const now = Date.now()
      if (now - lastTap < 300) {
        setLiked(true)
        setShowHeart(true)
        setTimeout(()=>setShowHeart(false), 600)
        burst(); try { (navigator as any).vibrate?.(flavor === 'black' ? 18 : 8) } catch {}
        const { unlocked } = addEvent('like')
        if (unlocked.length) pushToast(`Unlocked: ${unlocked[0].title} 🏅`)
        else pushToast('Liked')
      }
      lastTap = now
    }
    const el = videoRef.current
    if (!el) return
    el.addEventListener('click', handler)
    return () => el.removeEventListener('click', handler)
  }, [pushToast, flavor])

  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    const onEnded = () => v.currentTime = 0
    v.addEventListener('ended', onEnded)
    const onTime = () => {
      if (v.currentTime > 1) {
        v.removeEventListener('timeupdate', onTime)
        addEvent('watch')
      }
    }
    v.addEventListener('timeupdate', onTime)
    return () => {
      v.removeEventListener('ended', onEnded)
      v.removeEventListener('timeupdate', onTime)
    }
  }, [])

  useEffect(() => {
    if (!hasExternalSubs) return
    const v = videoRef.current
    if (!v) return
    const setModes = () => {
      const list = v.textTracks
      for (let i = 0; i < list.length; i++) {
        const t = list[i]
        if (lang === 'off') t.mode = 'disabled'
        else if (lang === 'en') t.mode = i === 0 ? 'showing' : 'disabled'
        else if (lang === 'hi') t.mode = i === 1 ? 'showing' : 'disabled'
      }
    }
    // apply immediately and on metadata load (when tracks attach)
    setModes()
    const onLoad = () => setModes()
    v.addEventListener('loadedmetadata', onLoad)
    return () => v.removeEventListener('loadedmetadata', onLoad)
  }, [lang, hasExternalSubs])

  const share = async (e?: any) => {
    const url = window.location.origin + src
    const caption = `${item.title || `My clip #${index+1}`}`
    if (navigator.share) {
      try { await navigator.share({ title: 'LingoReels', text: caption, url }); const { unlocked } = addEvent('share'); if (unlocked.length) pushToast(`Unlocked: ${unlocked[0].title} 🏅`); else pushToast('Shared'); burst(e); } catch {}
    } else {
      await navigator.clipboard.writeText(`${caption}\n${url}`)
      const { unlocked } = addEvent('share')
      if (unlocked.length) pushToast(`Unlocked: ${unlocked[0].title} 🏅`)
      else pushToast('Copied to clipboard')
      burst(e)
    }
    try { (navigator as any).vibrate?.(flavor === 'black' ? 16 : 10) } catch {}
  }

  const copyShareUrl = async (e?: any) => {
    const url = window.location.origin + src
    try { await navigator.clipboard.writeText(url); showCopied('Copied!', e); } catch {}
    try { (navigator as any).vibrate?.(flavor === 'black' ? 14 : 8) } catch {}
    const { unlocked } = addEvent('share')
    if (unlocked.length) pushToast(`Unlocked: ${unlocked[0].title} 🏅`)
    burst(e)
  }

  const workId = item.id.split('/')[0]
  const fileName = item.id.split('/').slice(1).join('/') || item.id

  const refreshOne = async () => {
    try {
      const res = await fetch('/api/feed')
      const data = await res.json()
      const next = (data.items || []).find((x: any) => x.id === item.id)
      if (next) onMetaUpdate(next)
    } catch {}
  }

  const saveEdits = async (e: any) => {
    e.stopPropagation()
    try {
      const hashtags = tagsEdit.split(/\s+/).filter(Boolean)
      await updateMetadata(workId, { creator: creatorEdit || undefined, clips: [{ file: fileName, title: titleEdit, hashtags, caption: `${titleEdit} ${hashtags.join(' ')}` }] })
      onMetaUpdate({ title: titleEdit, hashtags, creator: creatorEdit || item.creator })
      await refreshOne()
      setEditing(false)
      const { unlocked } = addEvent('edit')
      if (unlocked.length) pushToast(`Unlocked: ${unlocked[0].title} 🏅`)
      else pushToast('Saved')
    } catch (err) {
      pushToast((err as Error).message || 'Save failed')
    }
  }

  const cycleSubStyle = () => {
    setSubStyle(s => {
      const next = s === 'shadow' ? 'clean' : s === 'clean' ? 'box' : s === 'box' ? 'neon' : 'shadow'
      pushToast(`Subtitles: ${next}`)
      return next
    })
  }

  // Comments button already opens drawer; increment on send handled inside Comments? For now, increment when opening.
  const onOpenCommentsWrapped = () => {
    const { unlocked } = addEvent('comment')
    if (unlocked.length) pushToast(`Unlocked: ${unlocked[0].title} 🏅`)
    onOpenComments()
  }

  // Close drawers with ESC
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { if (editing) setEditing(false); if (coverOpen) setCoverOpen(false) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editing, coverOpen])

  // Focus trap refs for drawers
  const editRef = useRef<HTMLDivElement>(null)
  const coverRef = useRef<HTMLDivElement>(null)

  // Focus trap for Edit drawer
  useEffect(() => {
    if (!editing) return
    const root = editRef.current
    if (!root) return
    const q = 'a,button,input,select,textarea,[tabindex]:not([tabindex="-1"])'
    const nodes = Array.from(root.querySelectorAll<HTMLElement>(q)).filter(el => !el.hasAttribute('disabled'))
    nodes[0]?.focus()
    const onTrap = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return
      if (nodes.length === 0) return
      const first = nodes[0]
      const last = nodes[nodes.length-1]
      if (e.shiftKey) {
        if (document.activeElement === first) { e.preventDefault(); last.focus() }
      } else {
        if (document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    root.addEventListener('keydown', onTrap as any)
    return () => root.removeEventListener('keydown', onTrap as any)
  }, [editing])

  // Focus trap for Cover drawer
  useEffect(() => {
    if (!coverOpen) return
    const root = coverRef.current
    if (!root) return
    const q = 'a,button,input,select,textarea,[tabindex]:not([tabindex="-1"])'
    const nodes = Array.from(root.querySelectorAll<HTMLElement>(q)).filter(el => !el.hasAttribute('disabled'))
    nodes[0]?.focus()
    const onTrap = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return
      if (nodes.length === 0) return
      const first = nodes[0]
      const last = nodes[nodes.length-1]
      if (e.shiftKey) {
        if (document.activeElement === first) { e.preventDefault(); last.focus() }
      } else {
        if (document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    root.addEventListener('keydown', onTrap as any)
    return () => root.removeEventListener('keydown', onTrap as any)
  }, [coverOpen])

  return (
    <section id={id} className="h-[100svh] snap-center relative flex items-center justify-center" onClick={onClick}>
      {/* Confetti overlay */}
      {confetti && <ConfettiBurst origin={confettiOrigin} pieces={PIECES} pro={PRO} />}

      <VideoPlayer
        ref={videoRef}
        className={`max-h-[90svh] max-w-[90vw] rounded-2xl shadow-neon ${videoCueClass}`}
        src={src}
        autoPlay={active}
        muted={muted}
        playsInline
        loop
        tracks={hasExternalSubs && lang !== 'off' ? [
          ...(item.enSrt ? [{ kind: 'subtitles', src: item.enSrt, srcLang: 'en', label: 'English', default: true }] : []),
          ...(item.hiSrt ? [{ kind: 'subtitles', src: item.hiSrt, srcLang: 'hi', label: 'Hindi' }] : []),
        ] : undefined}
        onClick={onClick}
      />

      {/* Heart animation */}
      {showHeart && (
        <div className="absolute inset-0 grid place-items-center animate-ping">
          <div className="text-6xl">💖</div>
        </div>
      )}

      {/* Sidebar + metadata */}
      <div className="absolute right-4 bottom-24 space-y-4 relative">
        {/* Copied pill (fixed near trigger) */}
        {copiedPill && (
          <div className="fixed z-50 bg-white text-black text-xs px-2 py-1 rounded-full shadow"
            style={{ left: (copiedPos?.x ?? (window.innerWidth - 140)), top: (copiedPos?.y ?? 80) }}
          >{copiedPill}</div>
        )}
        {/* Rotating cover art above buttons */}
        <div className={`mx-auto w-12 h-12 rounded-lg overflow-hidden border border-white/20 shadow-sm animate-spin-slow ${PRO ? 'shadow-[0_0_20px_4px] shadow-fuchsia-400/20' : ''}`}>
          {item.cover ? (
            <img src={item.cover} alt="cover" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full grid place-items-center bg-white/10">🎵</div>
          )}
        </div>
        <SideButton icon={liked? '❤️':'🤍'} label="Like" onClick={(e)=>{e.stopPropagation(); setLiked(l=>!l); const { unlocked } = addEvent('like'); if (unlocked.length) pushToast(`Unlocked: ${unlocked[0].title} 🏅`); burst(e); try { (navigator as any).vibrate?.(HAPTIC) } catch {} }} longPressMs={LONG_MS} pro={PRO} glow={knobs.glow} buttonRing={knobs.buttonRing} />
        <SideButton icon="💬" label="Comments" onClick={(e)=>{e.stopPropagation(); onOpenCommentsWrapped()}} longPressMs={LONG_MS} pro={PRO} glow={knobs.glow} buttonRing={knobs.buttonRing} />
        <SideButton icon="🔗" label="Share" onClick={(e)=>{e.stopPropagation(); share(e)}} onLongPress={(e)=>{ e.stopPropagation(); copyShareUrl(e) }} longPressMs={LONG_MS} pro={PRO} glow={knobs.glow} buttonRing={knobs.buttonRing} />
        <SideButton icon="🔈" label={muted? 'Unmute': 'Mute'} onClick={(e)=>{e.stopPropagation(); setMuted(m=>!m)}} longPressMs={LONG_MS} pro={PRO} glow={knobs.glow} buttonRing={knobs.buttonRing} />
        <SideButton icon="💾" label="Download" onClick={(e)=>{e.stopPropagation(); window.open(src, '_blank')}} longPressMs={LONG_MS} pro={PRO} glow={knobs.glow} buttonRing={knobs.buttonRing} />
        <SideButton icon="🖼️" label="Cover" onClick={(e)=>{e.stopPropagation(); setCoverOpen(true)}} longPressMs={LONG_MS} pro={PRO} glow={knobs.glow} buttonRing={knobs.buttonRing} />
        {/* New: audio language cycle (dubbing) when alternates exist and not using burn-in */}
        {!preferBurnIn && availableAlt.length > 0 && (
          <SideButton
            icon="🎧"
            label={audioLang === 'base' ? 'Audio' : (audioLang || 'Audio').toUpperCase()}
            onClick={(e)=>{
              e.stopPropagation()
              const all = ['base', ...availableAlt]
              const i = all.indexOf(audioLang)
              setAudioLang(all[(i + 1) % all.length])
              try { (navigator as any).vibrate?.(PRO ? 14 : 8) } catch {}
              pushToast(audioLang === 'base' ? `Audio: ${availableAlt[0].toUpperCase()}` : 'Audio: Original')
            }}
            longPressMs={LONG_MS}
            pro={PRO}
            glow={knobs.glow}
            buttonRing={knobs.buttonRing}
          />
        )}
        {!preferBurnIn && hasExternalSubs && (
          <>
            <SideButton icon="🌐" label={lang.toUpperCase()} onClick={(e)=>{e.stopPropagation(); setLang(l => l==='en'?'hi': l==='hi'?'off':'en')}} longPressMs={LONG_MS} pro={PRO} glow={knobs.glow} buttonRing={knobs.buttonRing} />
            <SideButton icon="🎨" label={`Style: ${subStyle}`} onClick={(e)=>{e.stopPropagation(); cycleSubStyle()}} longPressMs={LONG_MS} pro={PRO} glow={knobs.glow} buttonRing={knobs.buttonRing} />
          </>
        )}
      </div>

      {/* Metadata text */}
      <div className="absolute left-4 bottom-10 text-sm opacity-90 max-w-[70vw] space-y-1">
        <div
          className="font-semibold"
          onPointerDown={(e)=>{ e.stopPropagation(); const el=e.currentTarget as HTMLElement; const t = window.setTimeout(async ()=>{ try { await navigator.clipboard.writeText(item.creator || '@creator_name'); showCopied('Copied!', { currentTarget: el }) } catch {}; try { (navigator as any).vibrate?.(flavor === 'black' ? 12 : 6) } catch {} }, LONG_MS); (e.currentTarget as any)._t=t }}
          onPointerUp={(e)=>{ const t=(e.currentTarget as any)._t; if (t) window.clearTimeout(t) }}
          onPointerLeave={(e)=>{ const t=(e.currentTarget as any)._t; if (t) window.clearTimeout(t) }}
        >{item.creator || '@creator_name'}</div>
        <div className="opacity-90"
          onPointerDown={(e)=>{ e.stopPropagation(); const el=e.currentTarget as HTMLElement; const text = item.title || 'Amazing clip title goes here'; const t = window.setTimeout(async ()=>{ try { await navigator.clipboard.writeText(text); showCopied('Copied!', { currentTarget: el }) } catch {}; try { (navigator as any).vibrate?.(flavor === 'black' ? 12 : 6) } catch {} }, LONG_MS); (e.currentTarget as any)._t=t }}
          onPointerUp={(e)=>{ const t=(e.currentTarget as any)._t; if (t) window.clearTimeout(t) }}
          onPointerLeave={(e)=>{ const t=(e.currentTarget as any)._t; if (t) window.clearTimeout(t) }}
        >{item.title || 'Amazing clip title goes here'}</div>
        <div className="text-xs opacity-70"
          onPointerDown={(e)=>{ e.stopPropagation(); const el=e.currentTarget as HTMLElement; const text = (item.hashtags && item.hashtags.length)? item.hashtags.join(' ') : '#lingo #reels #hindi #english'; const t = window.setTimeout(async ()=>{ try { await navigator.clipboard.writeText(text); showCopied('Copied!', { currentTarget: el }) } catch {}; try { (navigator as any).vibrate?.(flavor === 'black' ? 12 : 6) } catch {} }, LONG_MS); (e.currentTarget as any)._t=t }}
          onPointerUp={(e)=>{ const t=(e.currentTarget as any)._t; if (t) window.clearTimeout(t) }}
          onPointerLeave={(e)=>{ const t=(e.currentTarget as any)._t; if (t) window.clearTimeout(t) }}
        >{(item.hashtags && item.hashtags.length)? item.hashtags.join(' ') : '#lingo #reels #hindi #english'}</div>
        <button className="text-xs underline opacity-60 hover:opacity-100" onClick={(e)=>{e.stopPropagation(); setEditing(true)}}>Edit</button>
      </div>

      {/* Edit Drawer */}
      {editing && (
        <div ref={editRef} className="absolute inset-x-0 bottom-0 bg-black/80 backdrop-blur text-white p-4 space-y-2 border-t border-white/10" role="dialog" aria-modal="true" aria-label="Edit metadata">
          <div className="text-sm font-semibold">Edit metadata</div>
          <input value={titleEdit} onChange={e=>setTitleEdit(e.target.value)} placeholder="Title" className="w-full rounded bg-white/10 px-3 py-2 text-sm outline-none" />
          <div>
            <input value={tagsEdit} onChange={e=>setTagsEdit(e.target.value)} placeholder="#tags space-separated" className="w-full rounded bg-white/10 px-3 py-2 text-sm outline-none" />
            <HashtagAssistant text={`${titleEdit} ${creatorEdit}`} locale="en-IN" inline onPick={(t)=> setTagsEdit(s => (s ? s + ' ' : '') + t)} className="mt-2" />
          </div>
          <input value={creatorEdit} onChange={e=>setCreatorEdit(e.target.value)} placeholder="Creator (optional, applies to all clips)" className="w-full rounded bg:white/10 bg-white/10 px-3 py-2 text-sm outline-none" />
          <div className="flex gap-3 text-sm">
            <button className="rounded bg-white text-black px-3 py-1" onClick={saveEdits}>Save</button>
            <button className="rounded border border-white/30 px-3 py-1" onClick={(e)=>{e.stopPropagation(); setEditing(false)}}>Cancel</button>
          </div>
        </div>
      )}

      {/* Cover Drawer */}
      {coverOpen && (
        <div ref={coverRef} className="absolute inset-x-0 bottom-0 bg-black/85 backdrop-blur p-4 border-t border-white/10" role="dialog" aria-modal="true" aria-label="Choose cover">
          <div className="text-sm font-semibold mb-2">Choose cover</div>
          <div className="flex gap-3">
            {['01','02','03'].map((k) => (
              <button key={k} className={`relative w-24 h-36 rounded overflow-hidden border ${item.cover?.includes('.' + k + '.') ? 'border-fuchsia-400/80' : 'border-white/20'}`} onClick={async (e)=>{
                e.stopPropagation()
                const workId = item.id.split('/')[0]
                const fileName = item.id.split('/').slice(1).join('/') || item.id
                const chosen = `${fileName.replace(/\.mp4$/, '')}.${k}.jpg`
                try {
                  await updateMetadata(workId, { clips: [{ file: fileName, title: item.title || undefined, hashtags: item.hashtags || undefined }] })
                  onMetaUpdate({ cover: `/api/download?p=${encodeURIComponent(`${workId}/${chosen}`)}` })
                  setCoverOpen(false)
                  pushToast('Cover updated')
                } catch { pushToast('Failed to update cover') }
              }} aria-label={`Select cover ${k}`}>
                <img src={`${item.cover?.replace(/\.[0-9][0-9]\.jpg$/, '')}.${k}.jpg`} alt={`cover ${k}`} className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
          <div className="mt-3 text-sm flex gap-3">
            <button className="rounded bg-white text-black px-3 py-1" onClick={(e)=>{e.stopPropagation(); setCoverOpen(false)}}>Done</button>
          </div>
        </div>
      )}

      {/* Footer index */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 text-xs opacity-60">{index+1} / {total}</div>
    </section>
  )
}

function ConfettiBurst({ origin, pieces = 18, pro = false }: { origin?: {x:number,y:number}|null, pieces?: number, pro?: boolean }) {
  const reduceMotion = useReducedMotion()
  if (reduceMotion) return null
  const colors = pro ? ['#a78bfa','#22d3ee','#f472b6','#34d399','#60a5fa','#fde047'] : ['#a78bfa','#22d3ee','#f472b6','#34d399']
  const arr = Array.from({ length: pieces }).map((_, i) => i)
  const baseX = origin?.x ?? (window.innerWidth - 56)
  const baseY = origin?.y ?? (window.innerHeight - 160)
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden z-40">
      {arr.map((i) => {
        const dx = (-40 + Math.random()*80) * (pro ? 1.4 : 1)
        const dy = (100 + Math.random()*120) * (pro ? 1.2 : 1)
        const rot = Math.random()*360
        const c = colors[i % colors.length]
        const d = pro ? 1.1 : 0.85
        return (
          <motion.span key={i}
            initial={{ x: baseX, y: baseY, rotate: 0, opacity: 0.95 }}
            animate={{ x: baseX + dx, y: baseY + dy, rotate: rot, opacity: 0 }}
            transition={{ duration: d, ease: 'easeOut' }}
            className={`absolute ${pro ? 'w-1.5 h-3 rounded-sm' : 'w-1 h-2 rounded-sm'}`}
            style={{ backgroundColor: c }}
          />
        )
      })}
    </div>
  )
}

function SideButton({ icon, label, onClick, onLongPress, longPressMs = 520, pro = false, glow = 'normal', buttonRing = false }: { icon: string; label: string; onClick?: (e: any)=>void; onLongPress?: (e: any)=>void; longPressMs?: number; pro?: boolean; glow?: 'normal'|'pro'|string; buttonRing?: boolean }) {
  const holdRef = useRef<number | null>(null)
  const firedRef = useRef(false)
  const [glowPulse, setGlowPulse] = useState(false)
  const clear = () => { if (holdRef.current) { window.clearTimeout(holdRef.current); holdRef.current = null } }
  const ringClass = buttonRing ? 'ring-2 ring-fuchsia-300/60' : ''
  const glowClass = glow === 'pro' ? 'shadow-[0_0_24px_6px] shadow-fuchsia-400/30' : 'shadow-glow'
  const keyActivate = (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick?.(e) } }
  return (
    <motion.button
      whileHover={{ scale: 1.06 }}
      whileTap={{ scale: 0.92, opacity: 0.95 }}
      onPointerDown={(e)=>{ firedRef.current = false; setGlowPulse(true); window.setTimeout(()=> setGlowPulse(false), 140); clear(); holdRef.current = window.setTimeout(()=>{ firedRef.current = true; onLongPress?.(e) }, longPressMs) }}
      onPointerUp={(e)=>{ clear() }}
      onPointerLeave={(e)=>{ clear() }}
      onClick={(e)=>{ if (firedRef.current) { e.preventDefault(); e.stopPropagation(); firedRef.current = false; return } onClick?.(e) }}
      className={`pointer-events-auto grid place-items-center w-12 h-12 rounded-full transition relative bg-white/10 hover:bg-white/20 ${ringClass} ${glowClass} focus:outline-none focus-visible:ring-2 focus-visible:ring-fuchsia-300/70`}
      aria-label={label}
      title={label}
      onKeyDown={keyActivate}
    >
      <span aria-hidden>{icon}</span>
    </motion.button>
  )
}

function JobPill({ status, percent, logTail }: { status: 'queued'|'running'|'done'|'error'; percent?: number; logTail?: string }) {
  const isDone = status === 'done'
  const isError = status === 'error'
  return (
    <div className={`glass rounded-full px-3 py-1.5 text-xs border ${isDone? 'border-emerald-300/40' : isError? 'border-rose-300/40' : 'border-white/20'}`}
      aria-live="polite"
    >
      {isDone && 'Processing complete'}
      {isError && 'Processing failed'}
      {!isDone && !isError && (
        <span>Processing… {typeof percent === 'number' ? `${percent}%` : ''}</span>
      )}
    </div>
  )
}
