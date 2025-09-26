"use client"
import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'

export type TrackDef = { kind?: string; src: string; srcLang?: string; label?: string; default?: boolean }

export type VideoPlayerProps = {
  src: string
  autoPlay?: boolean
  muted?: boolean
  loop?: boolean
  playsInline?: boolean
  className?: string
  onClick?: (e: any) => void
  tracks?: TrackDef[]
}

// Full-screen video player with optional HLS playback. Falls back to native MP4.
export const VideoPlayer = forwardRef<HTMLVideoElement, VideoPlayerProps>(function VideoPlayer(
  { src, autoPlay, muted, loop, playsInline, className = '', onClick, tracks },
  ref
) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const hlsRef = useRef<any>(null)
  const [ready, setReady] = useState(false)
  const reduceMotion = useReducedMotion()

  useImperativeHandle(ref, () => videoRef.current as HTMLVideoElement, [])

  useEffect(() => {
    let cancelled = false

    async function attach() {
      setReady(false)

      const isM3U8 = /\.m3u8($|\?)/i.test(src)
      if (!isM3U8) {
        // Detach any existing hls first
        if (hlsRef.current) {
          try { hlsRef.current.destroy() } catch {}
          hlsRef.current = null
        }
        const v = videoRef.current
        if (!v || cancelled) return
        v.src = src
        try { v.load() } catch {}
        if (!cancelled) setReady(true)
        return
      }

      try {
        const mod: any = await import('hls.js')
        const Hls = mod?.default || mod
        const v = videoRef.current
        if (!v || cancelled) return

        if (Hls && Hls.isSupported()) {
          if (hlsRef.current) {
            try { hlsRef.current.destroy() } catch {}
            hlsRef.current = null
          }
          const hls = new Hls({ enableWorker: true, lowLatencyMode: true, backBufferLength: 60, maxBufferLength: 30 })
          hlsRef.current = hls
          hls.attachMedia(v)
          hls.on(Hls.Events.MEDIA_ATTACHED, () => { if (!cancelled) hls.loadSource(src) })
          hls.on(Hls.Events.MANIFEST_PARSED, () => { if (!cancelled) setReady(true) })
          hls.on(Hls.Events.ERROR, (_e: any, data: any) => {
            if (data?.fatal) {
              try { hls.destroy() } catch {}
              hlsRef.current = null
              const vv = videoRef.current
              if (!vv) return
              vv.src = src
              try { vv.load() } catch {}
              setReady(true)
            }
          })
        } else if (typeof v.canPlayType === 'function' && v.canPlayType('application/vnd.apple.mpegurl')) {
          v.src = src
          try { v.load() } catch {}
          if (!cancelled) setReady(true)
        } else {
          v.src = src
          try { v.load() } catch {}
          if (!cancelled) setReady(true)
        }
      } catch {
        const v = videoRef.current
        if (!v) return
        v.src = src
        try { v.load() } catch {}
        if (!cancelled) setReady(true)
      }
    }

    attach()
    return () => {
      cancelled = true
      if (hlsRef.current) {
        try { hlsRef.current.destroy() } catch {}
        hlsRef.current = null
      }
    }
  }, [src])

  // Neon progress bar
  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    const onTime = () => setProgress((v.currentTime / Math.max(1, v.duration || 1)) * 100)
    const onLoaded = () => setProgress(0)
    v.addEventListener('timeupdate', onTime)
    v.addEventListener('loadedmetadata', onLoaded)
    return () => { v.removeEventListener('timeupdate', onTime); v.removeEventListener('loadedmetadata', onLoaded) }
  }, [])
  const [progress, setProgress] = useState(0)

  return (
    <div className="relative">
      <video
        ref={videoRef}
        className={className}
        autoPlay={autoPlay}
        muted={muted}
        loop={loop}
        playsInline={playsInline}
        controls={false}
        onClick={onClick}
      >
        {tracks?.map((t, i) => (
          <track key={i} kind={(t.kind as any) || 'subtitles'} src={t.src} srcLang={t.srcLang} label={t.label} default={t.default} />
        ))}
      </video>
      {/* Progress */}
      {!reduceMotion && (
        <motion.div
          aria-hidden
          className="pointer-events-none absolute left-0 right-0 -bottom-2 h-0.5 overflow-hidden"
          initial={{ opacity: 0 }}
          animate={{ opacity: ready ? 1 : 0 }}
        >
          <div className="h-full bg-gradient-to-r from-fuchsia-400 via-indigo-400 to-emerald-300 rounded-full shadow-[0_0_12px_2px_rgba(217,70,239,0.45)]" style={{ width: `${progress}%` }} />
        </motion.div>
      )}
    </div>
  )
})

export default VideoPlayer
