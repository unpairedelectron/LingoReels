"use client"
import { useEffect, useRef, useState } from 'react'

export function SmartCutsTimeline({ videoUrl, duration, startSec, endSec, onChange, reducedMotion }: { videoUrl: string; duration: number; startSec: number; endSec: number; onChange: (s:number, e:number)=>void; reducedMotion?: boolean }) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [dragging, setDragging] = useState<null | 'start' | 'end'>(null)
  const [bars, setBars] = useState<number[]>([])

  // Try to generate a rough waveform; fall back to decorative if decoding fails
  useEffect(() => {
    let cancelled = false
    async function gen() {
      try {
        const res = await fetch(videoUrl)
        const buf = await res.arrayBuffer()
        const ac = new (window.AudioContext || (window as any).webkitAudioContext)()
        const audio = await ac.decodeAudioData(buf).catch(() => null as any)
        if (!audio) throw new Error('decode-failed')
        const ch = audio.getChannelData(0)
        const samplesPerBar = Math.max(1, Math.floor(ch.length / 120))
        const out: number[] = []
        for (let i=0;i<120;i++) {
          const start = i*samplesPerBar
          let sum = 0
          for (let j=0;j<samplesPerBar && start+j<ch.length;j++) sum += Math.abs(ch[start+j])
          out.push(Math.min(1, sum / samplesPerBar * 4))
        }
        if (!cancelled) setBars(out)
        try { ac.close() } catch {}
      } catch {
        // fallback decorative bars
        const out = Array.from({ length: 120 }, (_,i) => 0.3 + 0.7*Math.abs(Math.sin(i/9)) * (0.6 + 0.4*Math.sin(i/5)))
        if (!cancelled) setBars(out)
      }
    }
    if (videoUrl) gen()
    return () => { cancelled = true }
  }, [videoUrl])

  // Map pointer x to seconds in range
  const pxToSec = (clientX: number) => {
    const el = containerRef.current
    if (!el || duration<=0) return 0
    const rect = el.getBoundingClientRect()
    const pct = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
    return pct * duration
  }

  const onDown = (type: 'start'|'end') => (e: React.PointerEvent) => {
    ;(e.target as HTMLElement).setPointerCapture?.((e as any).pointerId)
    setDragging(type)
  }
  const onMove = (e: React.PointerEvent) => {
    if (!dragging) return
    const sec = pxToSec(e.clientX)
    if (dragging === 'start') {
      const s = Math.max(0, Math.min(sec, endSec-0.5))
      onChange(s, endSec)
    } else {
      const eSec = Math.min(duration, Math.max(sec, startSec+0.5))
      onChange(startSec, eSec)
    }
  }
  const onUp = () => setDragging(null)

  // keyboard handlers on sliders
  const step = (e: React.KeyboardEvent, which: 'start'|'end', dir: -1|1) => {
    e.preventDefault()
    const inc = (e.shiftKey ? 2 : 0.5) * dir
    if (which==='start') onChange(Math.max(0, Math.min(startSec+inc, endSec-0.5)), endSec)
    else onChange(startSec, Math.min(duration, Math.max(endSec+inc, startSec+0.5)))
  }

  const pct = (sec: number) => duration ? (sec/duration)*100 : 0

  return (
    <div className="glass rounded-glass border border-white/10 p-3" role="group" aria-roledescription="Trim timeline">
      {/* waveform */}
      <div ref={containerRef} className="relative h-20 select-none" onPointerMove={onMove} onPointerUp={onUp}>
        {/* bars */}
        <div className="absolute inset-0 flex items-end gap-[2px] px-2" aria-hidden>
          {bars.map((v,i)=> (
            <div key={i} className="flex-1 bg-gradient-to-t from-fuchsia-400/30 via-cyan-400/30 to-emerald-400/30 rounded-t" style={{ height: `${Math.max(8, v*72)}px`, transition: reducedMotion ? 'none' : 'height 300ms ease' }} />
          ))}
        </div>
        {/* selection mask */}
        <div className="absolute inset-0 bg-black/40" aria-hidden />
        <div className="absolute inset-y-0" style={{ left: `${pct(startSec)}%`, width: `${Math.max(0, pct(endSec)-pct(startSec))}%` }}>
          <div className="absolute inset-0 bg-gradient-to-r from-fuchsia-500/20 via-cyan-500/20 to-emerald-500/20 rounded" />
        </div>
        {/* handles */}
        <button
          className="absolute -top-1 bottom-0 w-4 -ml-2 bg-white/90 text-black rounded-full border border-white/20 shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/70"
          style={{ left: `${pct(startSec)}%` }}
          role="slider" aria-label="Trim start" aria-valuemin={0} aria-valuemax={Math.max(0, Math.floor(duration))} aria-valuenow={Math.floor(startSec)}
          onPointerDown={onDown('start')}
          onKeyDown={(e)=>{ if (e.key==='ArrowLeft') step(e,'start',-1); if (e.key==='ArrowRight') step(e,'start',1) }}
        />
        <button
          className="absolute -top-1 bottom-0 w-4 -ml-2 bg-white/90 text-black rounded-full border border-white/20 shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/70"
          style={{ left: `${pct(endSec)}%` }}
          role="slider" aria-label="Trim end" aria-valuemin={0} aria-valuemax={Math.max(0, Math.floor(duration))} aria-valuenow={Math.floor(endSec)}
          onPointerDown={onDown('end')}
          onKeyDown={(e)=>{ if (e.key==='ArrowLeft') step(e,'end',-1); if (e.key==='ArrowRight') step(e,'end',1) }}
        />
      </div>
      <div className="mt-2 text-[11px] text-white/70">Tip: Use Arrow keys to fine-tune. Shift for larger steps. ESC to close preview.</div>
    </div>
  )
}

export function PreviewClipButton({ url, start, end, reducedMotion }: { url: string; start: number; end: number; reducedMotion?: boolean }) {
  const vRef = useRef<HTMLVideoElement | null>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    if (open) window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])
  useEffect(() => {
    const v = vRef.current
    if (!v) return
    if (!open) { try { v.pause() } catch {} ; return }
    const play = async () => {
      try {
        v.currentTime = Math.max(0, start)
        await v.play()
      } catch {}
    }
    play()
    const onTime = () => { if (v.currentTime >= Math.max(start, Math.min(end, v.duration))) { try { v.pause() } catch {} } }
    v.addEventListener('timeupdate', onTime)
    return () => { v.removeEventListener('timeupdate', onTime) }
  }, [open, start, end])
  if (!url) return null
  return (
    <>
      <button type="button" onClick={()=> setOpen(true)} className="rounded-full border border-white/30 px-3 py-1 text-xs hover:bg-white/10">Play preview</button>
      {open && (
        <div className="fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/70" onClick={()=> setOpen(false)} />
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[92vw] max-w-[640px] glass rounded-glass border border-white/20 p-3" role="dialog" aria-modal="true" aria-label="Preview clip">
            <div className="flex items-center justify-between mb-2">
              <div className="text-sm font-semibold">Preview clip</div>
              <button className="text-sm opacity-70 hover:opacity-100" onClick={()=> setOpen(false)} aria-label="Close preview">✕</button>
            </div>
            <video ref={vRef} src={url} controls className="w-full rounded-lg bg-black" style={{ transition: reducedMotion ? 'none' : 'filter 400ms ease' }} />
            <div className="mt-2 text-xs text-white/70">Playing {fmtTime(start)} → {fmtTime(end)}</div>
          </div>
        </div>
      )}
    </>
  )
}

function fmtTime(sec: number) {
  sec = Math.max(0, Math.floor(sec || 0))
  const m = Math.floor(sec/60)
  const s = Math.floor(sec%60)
  return `${m}:${s.toString().padStart(2,'0')}`
}
