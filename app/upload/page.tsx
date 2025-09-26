"use client"
import { useState, DragEvent, useEffect, useRef } from 'react'
import Link from 'next/link'
import { HashtagAssistant } from '../../components/HashtagAssistant'
import { SmartCutsTimeline as MiniTimeline, PreviewClipButton } from '../../components/SmartCutsTimeline'

// time formatter used in UI
const fmtTime = (val: number) => {
  let sec = Math.max(0, Math.floor(val || 0))
  const m = Math.floor(sec/60)
  const s = Math.floor(sec%60)
  return `${m}:${s.toString().padStart(2,'0')}`
}

// Upload with cosmic template selector and progress pill that polls /api/job until done
export default function UploadPage() {
  const [file, setFile] = useState<File | null>(null)
  const [msg, setMsg] = useState<string>("")
  const [highlight, setHighlight] = useState(false)
  const [action, setAction] = useState<'subtitles' | 'smart_cuts' | 'voiceover'>('subtitles')
  const [busy, setBusy] = useState(false)

  // Flavor capabilities (from /api/flavor)
  const [flavor, setFlavor] = useState<'consumer'|'black'>('consumer')
  const [caps, setCaps] = useState<{ voiceoverModes: Array<'mix'|'replace'>; bgmPlaceholder?: boolean; brandPresets?: boolean; batchUpload?: boolean; ui?: { microflows?: { longPressMs: number; hapticStrength: number; glow: string; buttonRing: boolean } }; voiceover?: { modes: Array<'mix'|'replace'>; studioMixControls?: boolean; languages?: string[]; maxLanguages?: number; dubbingAltTracks?: boolean } } | null>(null)

  // Microflow overrides
  const [uiOverride, setUiOverride] = useState<{ longPressMs: number; hapticStrength: number; glow: string; buttonRing: boolean } | null>(null)
  const knobs = (() => {
    const d = { longPressMs: flavor==='black' ? 450 : 580, hapticStrength: flavor==='black' ? 16 : 10, glow: flavor==='black' ? 'pro' : 'normal', buttonRing: flavor==='black' }
    return { ...d, ...(caps?.ui?.microflows || {}), ...(uiOverride || {}) }
  })()

  // Template selector wiring
  type Template = 'neon' | 'clean' | 'boxed' | 'minimal'
  const [template, setTemplate] = useState<Template>('neon')

  // Voiceover mode (Black can choose replace)
  const [voiceoverMode, setVoiceoverMode] = useState<'mix'|'replace'>('mix')
  const [brandPreset, setBrandPreset] = useState<string>('default')
  const [bgm, setBgm] = useState<boolean>(false)
  const [selectedLangs, setSelectedLangs] = useState<string[]>([])

  // Job polling state
  const [jobId, setJobId] = useState<string | null>(null)
  const [jobStatus, setJobStatus] = useState<'queued' | 'running' | 'done' | 'error' | null>(null)
  const [percent, setPercent] = useState<number | null>(null)
  const [logTail, setLogTail] = useState<string | null>(null)
  // SSE ref to know if live stream is active
  const sseRef = useRef<EventSource | null>(null)

  // Hashtags assistant topic
  const [topic, setTopic] = useState<string>("")

  // Smart Cuts suggestions UI
  const [smartTips, setSmartTips] = useState<{ silence: boolean; filler: boolean; deadAir: boolean; jumpCut: boolean }>({ silence: true, filler: true, deadAir: true, jumpCut: false })

  // Smart Cuts 2.0 mini-timeline state
  const [videoUrl, setVideoUrl] = useState<string | null>(null)
  const [duration, setDuration] = useState<number>(0)
  const [trimStartSec, setTrimStartSec] = useState<number | null>(null)
  const [trimEndSec, setTrimEndSec] = useState<number | null>(null)
  const [reducedMotion, setReducedMotion] = useState<boolean>(false)

  // Batch Upload (Black)
  const [batchOpen, setBatchOpen] = useState(false)
  const [batchFiles, setBatchFiles] = useState<File[]>([])
  const [batchBusy, setBatchBusy] = useState(false)
  const [batchIndex, setBatchIndex] = useState(0)
  const [batchPercents, setBatchPercents] = useState<number[]>([])
  const [batchLogTail, setBatchLogTail] = useState<string>("")
  const batchRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // Load flavor + capabilities
    fetch('/api/flavor', { method: 'GET' })
      .then(r => r.json())
      .then((j) => {
        if (j?.flavor) setFlavor(j.flavor)
        if (j?.capabilities) setCaps(j.capabilities)
        // Initialize default dubbing languages on first load
        try {
          const langs: string[] = j?.capabilities?.voiceover?.languages || []
          const maxL = j?.capabilities?.voiceover?.maxLanguages || 1
          const def = langs.includes('hi') ? ['hi'] : (langs[0] ? [langs[0]] : [])
          setSelectedLangs(def.slice(0, maxL))
        } catch {}
      }).catch(()=>{})
    try {
      const raw = localStorage.getItem('ui:microflows')
      if (raw) setUiOverride(JSON.parse(raw))
    } catch {}
    const lastJob = localStorage.getItem('job:last')
    const dismissed = localStorage.getItem('job:dismissed')
    if (lastJob && dismissed !== lastJob) {
      setJobId(lastJob)
      setJobStatus('running')
    }
    // reduced-motion preference
    try {
      const mm = window.matchMedia('(prefers-reduced-motion: reduce)')
      setReducedMotion(mm.matches)
      const onRM = (e: MediaQueryListEvent) => setReducedMotion(e.matches)
      // @ts-ignore - older Safari
      mm.addEventListener ? mm.addEventListener('change', onRM) : mm.addListener(onRM)
      return () => { // cleanup listener on unmount
        // @ts-ignore
        mm.removeEventListener ? mm.removeEventListener('change', onRM) : mm.removeListener(onRM)
      }
    } catch {}
  }, [])

  // Create object URL and probe duration when file changes
  useEffect(() => {
    if (!file) {
      if (videoUrl) URL.revokeObjectURL(videoUrl)
      setVideoUrl(null)
      setDuration(0)
      setTrimStartSec(null)
      setTrimEndSec(null)
      return
    }
    const url = URL.createObjectURL(file)
    setVideoUrl(url)
    // Use a hidden video element to get duration
    const v = document.createElement('video')
    v.src = url
    v.preload = 'metadata'
    v.onloadedmetadata = () => {
      const d = Number.isFinite(v.duration) ? v.duration : 0
      setDuration(d)
      if (d && (trimStartSec == null || trimEndSec == null)) {
        setTrimStartSec(0)
        setTrimEndSec(d)
      }
    }
    return () => {
      try { v.src = '' } catch {}
      URL.revokeObjectURL(url)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file])

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'ui:microflows') {
        try { setUiOverride(e.newValue ? JSON.parse(e.newValue) : null) } catch {}
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!file) return
    try {
      setBusy(true)
      setMsg('Uploading...')
      const form = new FormData()
      form.append('file', file)
      const res = await fetch('/api/upload', { method: 'POST', body: form })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || 'Upload failed')

      setMsg(`Uploaded: ${json.filename}. Starting ${labelFor(action)}...`)

      // trigger background processing for selected action + template
      const body: any = { filename: json.filename, action, template }
      if (action === 'voiceover') {
        body.voiceoverMode = voiceoverMode
        const langs = (caps?.voiceover?.languages || [])
        const maxL = caps?.voiceover?.maxLanguages || 1
        const picked = selectedLangs.filter(l => langs.includes(l)).slice(0, maxL)
        if (picked.length) body.targetLanguages = picked
      }
      if (action === 'smart_cuts') {
        body.smartTips = smartTips
        if (typeof trimStartSec === 'number' && typeof trimEndSec === 'number' && trimEndSec > trimStartSec) {
          body.trimStartSec = Math.max(0, Math.floor(trimStartSec))
          body.trimEndSec = Math.max(body.trimStartSec + 1, Math.floor(trimEndSec))
        }
      }
      if (bgm) body.bgmPlaceholder = true
      if (caps?.brandPresets && brandPreset && brandPreset !== 'default') body.brandPreset = brandPreset
      const pRes = await fetch('/api/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      })
      const pJson = await pRes.json()
      if (!pRes.ok) throw new Error(pJson?.error || 'Process start failed')

      setJobId(pJson.jobId)
      setJobStatus('running')
      setMsg(`Processing started (${labelFor(action)} • ${prettyTemplate(template)}). We'll keep you posted below.`)

      // Persist job + body for cross-page banner and retry
      try {
        localStorage.setItem('job:last', pJson.jobId)
        localStorage.setItem('job:body', JSON.stringify(body))
        localStorage.removeItem('job:dismissed')
      } catch {}

      // Haptic-like feedback on Smart Cuts apply
      try { if (action === 'smart_cuts') (navigator as any).vibrate?.(knobs.hapticStrength) } catch {}
    } catch (err: any) {
      setMsg(`Error: ${err?.message || err}`)
      setJobStatus('error')
    } finally {
      setBusy(false)
    }
  }

  // Prefer live SSE stream; fallback to polling when SSE not active
  useEffect(() => {
    if (!jobId) return
    // Close previous stream if any
    try { sseRef.current?.close() } catch {}
    sseRef.current = null
    try {
      const es = new EventSource(`/api/job/stream?id=${encodeURIComponent(jobId)}`)
      sseRef.current = es
      es.onmessage = (e) => {
        try {
          const data = JSON.parse(e.data)
          if (!data || data.id !== jobId) return
          if (data.status) setJobStatus(data.status)
          if (typeof data.percent === 'number') setPercent(data.percent)
          else if (data.status === 'done') setPercent(100)
          if (typeof data.logTail === 'string') setLogTail(data.logTail)
          try { localStorage.setItem('job:lastStatus', JSON.stringify({ id: jobId, status: data.status, percent: data.percent, logTail: data.logTail })) } catch {}
          if (data.status === 'done' || data.status === 'error') {
            try { es.close() } catch {}
            sseRef.current = null
          }
        } catch {}
      }
      es.onerror = () => {
        // Let polling take over on transient errors
        try { es.close() } catch {}
        sseRef.current = null
      }
    } catch {
      sseRef.current = null
    }
    return () => { try { sseRef.current?.close() } catch {}; sseRef.current = null }
  }, [jobId])

  // Poll /api/job for status updates until done/error, keep localStorage in sync
  useEffect(() => {
    if (!jobId) return
    // Skip polling if SSE stream is active
    if (sseRef.current) return
    let cancelled = false
    const tick = async () => {
      try {
        const r = await fetch(`/api/job?id=${encodeURIComponent(jobId)}`)
        const j = await r.json()
        if (cancelled) return
        if (j?.status) setJobStatus(j.status)
        if (typeof j?.percent === 'number') setPercent(j.percent)
        if (j?.logTail) setLogTail(j.logTail)
        try { localStorage.setItem('job:lastStatus', JSON.stringify({ id: jobId, status: j.status, percent: j.percent, logTail: j.logTail })) } catch {}
        // stop when done or error
        if (j.status === 'done' || j.status === 'error') return
        setTimeout(tick, 1500)
      } catch {
        if (!cancelled) setTimeout(tick, 2000)
      }
    }
    tick()
    return () => { cancelled = true }
  }, [jobId])

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault(); e.stopPropagation()
    setHighlight(false)
    const f = e.dataTransfer.files?.[0]
    if (f) setFile(f)
  }

  // Accessibility helpers
  const keyActivate = (e: React.KeyboardEvent, cb: ()=>void) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cb() }
  }

  const retry = async () => {
    try {
      const raw = localStorage.getItem('job:body')
      if (!raw) return
      const body = JSON.parse(raw)
      setMsg('Retrying…')
      const pRes = await fetch('/api/process', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const pJson = await pRes.json()
      if (!pRes.ok) throw new Error(pJson?.error || 'Retry failed')
      setJobId(pJson.jobId)
      setJobStatus('running')
      setPercent(0)
      setLogTail('')
      try { localStorage.setItem('job:last', pJson.jobId); localStorage.removeItem('job:dismissed') } catch {}
    } catch (e: any) {
      setMsg(`Retry error: ${e?.message || e}`)
      setJobStatus('error')
    }
  }

  const dismiss = () => {
    try { if (jobId) localStorage.setItem('job:dismissed', jobId) } catch {}
    try { sseRef.current?.close() } catch {}
    sseRef.current = null
    setJobId(null)
    setJobStatus(null)
    setPercent(null)
    setLogTail(null)
  }

  // Batch drawer: focus trap + ESC close
  useEffect(() => {
    if (!batchOpen) return
    const root = batchRef.current
    if (!root) return
    const q = 'a,button,input,select,textarea,[tabindex]:not([tabindex="-1"])'
    const nodes = Array.from(root.querySelectorAll<HTMLElement>(q)).filter(el => !el.hasAttribute('disabled'))
    nodes[0]?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setBatchOpen(false) }
    const onTrap = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return
      if (nodes.length === 0) return
      const first = nodes[0]
      const last = nodes[nodes.length-1]
      if ((e as any).shiftKey) {
        if (document.activeElement === first) { e.preventDefault(); (last as any).focus() }
      } else {
        if (document.activeElement === last) { e.preventDefault(); (first as any).focus() }
      }
    }
    root.addEventListener('keydown', onTrap as any)
    window.addEventListener('keydown', onKey)
    return () => { root.removeEventListener('keydown', onTrap as any); window.removeEventListener('keydown', onKey) }
  }, [batchOpen])

  // Run batch sequentially with status updates
  const startBatch = async () => {
    if (!batchFiles.length) return
    setBatchBusy(true)
    setBatchIndex(0)
    setBatchPercents(Array(batchFiles.length).fill(0))
    setBatchLogTail('')
    for (let i = 0; i < batchFiles.length; i++) {
      setBatchIndex(i)
      const f = batchFiles[i]
      try {
        // Upload
        const form = new FormData()
        form.append('file', f)
        const res = await fetch('/api/upload', { method: 'POST', body: form })
        const json = await res.json()
        if (!res.ok) throw new Error(json?.error || 'Upload failed')
        // Process using current selections
        const body: any = { filename: json.filename, action, template }
        if (action === 'voiceover') {
          body.voiceoverMode = voiceoverMode
          const langs = (caps?.voiceover?.languages || [])
          const maxL = caps?.voiceover?.maxLanguages || 1
          const picked = selectedLangs.filter(l => langs.includes(l)).slice(0, maxL)
          if (picked.length) body.targetLanguages = picked
        }
        if (action === 'smart_cuts') {
          body.smartTips = smartTips
          if (typeof trimStartSec === 'number' && typeof trimEndSec === 'number' && trimEndSec > trimStartSec) {
            body.trimStartSec = Math.max(0, Math.floor(trimStartSec))
            body.trimEndSec = Math.max(body.trimStartSec + 1, Math.floor(trimEndSec))
          }
        }
        if (bgm) body.bgmPlaceholder = true
        if (caps?.brandPresets && brandPreset && brandPreset !== 'default') body.brandPreset = brandPreset
        const pRes = await fetch('/api/process', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        const pJson = await pRes.json()
        if (!pRes.ok) throw new Error(pJson?.error || 'Process start failed')
        try { localStorage.setItem('job:last', pJson.jobId); localStorage.setItem('job:body', JSON.stringify(body)); localStorage.removeItem('job:dismissed') } catch {}
        // Poll status for this job until done/error (keep as fallback now)
        let done = false
        while (!done) {
          try {
            const r = await fetch(`/api/job?id=${encodeURIComponent(pJson.jobId)}`)
            const j = await r.json()
            if (typeof j?.percent === 'number') setBatchPercents(prev => prev.map((v, idx) => idx===i ? j.percent : v))
            if (j?.logTail) setBatchLogTail(j.logTail)
            try { localStorage.setItem('job:lastStatus', JSON.stringify({ id: pJson.jobId, status: j.status, percent: j.percent, logTail: j.logTail })) } catch {}
            if (j.status === 'done' || j.status === 'error') done = true
            else await new Promise(r => setTimeout(r, 1400))
          } catch {
            await new Promise(r => setTimeout(r, 1600))
          }
        }
      } catch (e) {
        // Continue to next file on error
      }
    }
    setBatchBusy(false)
  }

  return (
    <main className="container mx-auto px-6 pt-10 pb-28 text-white">
      <h1 className="text-3xl font-extrabold">Upload Video</h1>
      <p className="text-white/70 mt-1">Drop a long video, we auto-clip and add bilingual subtitles.</p>

      <form onSubmit={onSubmit} className="mt-6 space-y-6">
        <div
          onDragOver={(e)=>{e.preventDefault(); setHighlight(true)}}
          onDragLeave={()=>setHighlight(false)}
          onDrop={onDrop}
          className={`glass rounded-glass p-8 grid place-items-center border-2 border-dashed transition ${highlight? 'border-fuchsia-400/60 bg-white/10': 'border-white/20'}`}
        >
          <div className="text-center">
            <div className="text-5xl">🌌</div>
            <div className="mt-2 font-semibold">Drag & Drop your video here</div>
            <div className="text-sm text-white/60">or</div>
            <label className="inline-block mt-3 rounded-full bg-white text-black px-4 py-2 cursor-pointer">
              <input type="file" accept="video/*" className="hidden" onChange={e => setFile(e.target.files?.[0] ?? null)} />
              Browse Files
            </label>
            {file && <div className="mt-3 text-sm text-white/80">Selected: {file.name}</div>}
          </div>
        </div>

        {/* Feature selection */}
        <div className="grid sm:grid-cols-3 gap-3" role="radiogroup" aria-label="Feature">
          <FeatureCard emoji="📝" title="Auto Subtitles (Eng+Hindi)" tooltip="Transcribe + translate, then style with your template" selected={action==='subtitles'} onClick={()=>setAction('subtitles')} onKeyDown={(e)=> keyActivate(e, ()=>setAction('subtitles'))} longPressMs={knobs.longPressMs} glow={knobs.glow} buttonRing={knobs.buttonRing} />
          <FeatureCard emoji="✂️" title="Smart Cuts" tooltip="Auto-trims silence, filler, dead-air with smart jump cuts" selected={action==='smart_cuts'} onClick={()=>setAction('smart_cuts')} onKeyDown={(e)=> keyActivate(e, ()=>setAction('smart_cuts'))} longPressMs={knobs.longPressMs} glow={knobs.glow} buttonRing={knobs.buttonRing} />
          <FeatureCard emoji="🗣️" title="AI Voiceover" tooltip="Synthesize bilingual voiceovers; Black can replace original audio" selected={action==='voiceover'} onClick={()=>setAction('voiceover')} onKeyDown={(e)=> keyActivate(e, ()=>setAction('voiceover'))} longPressMs={knobs.longPressMs} glow={knobs.glow} buttonRing={knobs.buttonRing} />
        </div>

        {/* Smart Cuts tips */}
        {action === 'smart_cuts' && (
          <SmartCutsTips value={smartTips} onChange={(v)=>{ setSmartTips(v); try { (navigator as any).vibrate?.(knobs.hapticStrength) } catch {} }} />
        )}

        {/* Smart Cuts 2.0 mini-timeline */}
        {action === 'smart_cuts' && file && (
          <section className="-mt-2" aria-label="Mini timeline">
            <h3 className="text-xs uppercase tracking-wider text-white/60 mb-2">Mini timeline</h3>
            <MiniTimeline
              videoUrl={videoUrl || ''}
              duration={duration}
              reducedMotion={reducedMotion}
              startSec={trimStartSec ?? 0}
              endSec={trimEndSec ?? Math.max(1, Math.floor(duration || 1))}
              onChange={(s,e)=>{ setTrimStartSec(s); setTrimEndSec(e) }}
            />
            <div className="mt-2 flex items-center gap-3 text-xs">
              <span className="opacity-70">Trim:</span>
              <code className="px-2 py-0.5 rounded bg-white/10 border border-white/10">{fmtTime(trimStartSec || 0)}</code>
              <span>to</span>
              <code className="px-2 py-0.5 rounded bg-white/10 border border-white/10">{fmtTime(trimEndSec || Math.max(1, Math.floor(duration || 1)))}</code>
              <PreviewClipButton url={videoUrl || ''} start={trimStartSec || 0} end={trimEndSec || Math.max(1, Math.floor(duration || 1))} reducedMotion={reducedMotion} />
            </div>
          </section>
        )}

        {/* Voiceover options (Black can choose replace) */}
        {action === 'voiceover' && (
          <div className="flex flex-col gap-3 text-sm">
            <div className="flex flex-wrap items-center gap-3">
              <label className="opacity-70">Voiceover mix mode</label>
              <select
                value={voiceoverMode}
                onChange={(e)=> setVoiceoverMode(e.target.value as 'mix'|'replace')}
                className="rounded-full border border-white/30 bg-transparent px-3 py-1"
              >
                <option value="mix">Mix (default)</option>
                <option value="replace" disabled={!caps?.voiceoverModes?.includes('replace')}>Replace {caps?.voiceoverModes?.includes('replace') ? '' : '(Black)'}
                </option>
              </select>
              {/* Brand preset (gated) */}
              <label className="opacity-70 ml-2">Brand preset</label>
              <select value={brandPreset} onChange={(e)=> setBrandPreset(e.target.value)} className="rounded-full border border-white/30 bg-transparent px-3 py-1" disabled={!caps?.brandPresets}>
                <option value="default">Default</option>
                <option value="aurora">Aurora</option>
                <option value="onyx">Onyx</option>
                <option value="neon">Neon</option>
              </select>
              {!caps?.brandPresets && <span className="text-white/50">(Black)</span>}
              {flavor === 'black' && <span className="text-emerald-300">Pro</span>}
            </div>

            {/* Dub to multi-select (gated by capabilities.voiceover) */}
            <div className="flex flex-col gap-2">
              <label className="opacity-70">Dub to</label>
              <div className="flex flex-wrap gap-2">
                {(caps?.voiceover?.languages || ['hi']).map(code => {
                  const maxL = caps?.voiceover?.maxLanguages || 1
                  const active = selectedLangs.includes(code)
                  const atLimit = !active && selectedLangs.length >= maxL
                  const disabled = atLimit
                  const labelMap: Record<string,string> = { hi: 'Hindi', en: 'English', es: 'Spanish', ta: 'Tamil', te: 'Telugu' }
                  return (
                    <button
                      key={code}
                      type="button"
                      aria-pressed={active}
                      aria-label={`Toggle ${labelMap[code] || code}`}
                      onClick={() => {
                        setSelectedLangs(prev => {
                          if (prev.includes(code)) return prev.filter(x => x !== code)
                          if (prev.length >= maxL) return prev
                          return [...prev, code]
                        })
                      }}
                      className={`rounded-full px-3 py-1 border text-xs transition ${active ? 'bg-fuchsia-500/20 border-fuchsia-400/50' : 'bg-white/5 border-white/20 hover:bg-white/10'} ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
                      disabled={disabled}
                    >{labelMap[code] || code}</button>
                  )
                })}
              </div>
              <div className="text-xs text-white/60">{selectedLangs.length}/{caps?.voiceover?.maxLanguages || 1} selected</div>
            </div>
          </div>
        )}

        {/* BGM placeholder toggle */}
        <div className="flex items-center gap-3 text-sm">
          <label className="opacity-70">Beat-ready background</label>
          <input type="checkbox" checked={bgm} onChange={(e)=> setBgm(e.target.checked)} className="accent-fuchsia-400" />
          <span className="opacity-60">Adds a light beat bed (placeholder)</span>
        </div>

        {/* Batch upload entry (gated) */}
        <div className="mt-2">
          <button type="button" onClick={()=> caps?.batchUpload ? setBatchOpen(true) : null} disabled={!caps?.batchUpload} className={`glass rounded-glass px-4 py-2 border text-sm ${caps?.batchUpload ? 'hover:bg-white/10 border-white/20' : 'opacity-60 cursor-not-allowed border-white/10'}`}>Batch upload (Black)</button>
        </div>

        {/* Template selector (wired to /api/process via template) */}
        <section className="mt-2">
          <h2 className="text-sm uppercase tracking-wider text-white/60 mb-2">Subtitle / Brand Template</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <TemplateCard label="Neon" code="neon" selected={template==='neon'} onClick={()=>setTemplate('neon')} onKeyDown={(e)=> keyActivate(e, ()=>setTemplate('neon'))} glow={knobs.glow} buttonRing={knobs.buttonRing} />
            <TemplateCard label="Clean" code="clean" selected={template==='clean'} onClick={()=>setTemplate('clean')} onKeyDown={(e)=> keyActivate(e, ()=>setTemplate('clean'))} glow={knobs.glow} buttonRing={knobs.buttonRing} />
            <TemplateCard label="Boxed" code="boxed" selected={template==='boxed'} onClick={()=>setTemplate('boxed')} onKeyDown={(e)=> keyActivate(e, ()=>setTemplate('boxed'))} glow={knobs.glow} buttonRing={knobs.buttonRing} />
            <TemplateCard label="Minimal" code="minimal" selected={template==='minimal'} onClick={()=>setTemplate('minimal')} onKeyDown={(e)=> keyActivate(e, ()=>setTemplate('minimal'))} glow={knobs.glow} buttonRing={knobs.buttonRing} />
          </div>
        </section>

        {/* Hashtag assistant (inline) */}
        <section className="mt-2">
          <h2 className="text-sm uppercase tracking-wider text-white/60 mb-2">Hashtag suggestions</h2>
          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
            <input value={topic} onChange={(e)=> setTopic(e.target.value)} placeholder="Title or topic (optional)" className="w-full sm:w-72 rounded-full bg-white/10 px-4 py-2 text-sm outline-none border border-white/20" />
            <HashtagAssistant text={topic || (file?.name || '')} locale="en-IN" inline copyOnPick className="flex-1" />
          </div>
          <p className="text-xs text-white/50 mt-1">Click a tag to copy instantly.</p>
        </section>

        <button className="rounded-full bg-white text-black px-6 py-2 font-medium disabled:opacity-50" disabled={!file || busy}>{busy? 'Working...' : `Upload & ${labelFor(action)}`}</button>
        {msg && <p className="text-sm text-white/70">{msg}</p>}
      </form>

      {/* Progress pill that guides user to Reels when done */}
      {jobId && (
        <ProgressPill
          status={jobStatus || 'running'}
          percent={percent ?? undefined}
          logTail={logTail ?? undefined}
          onRetry={retry}
          onDismiss={dismiss}
        />
      )}

      {/* Batch drawer */}
      {batchOpen && (
        <div ref={batchRef} className="fixed inset-0 z-40">
          <div className="absolute inset-0 bg-black/60" onClick={()=> setBatchOpen(false)} />
          <div className="absolute left-1/2 -translate-x-1/2 top-20 w-[92vw] max-w-[720px] glass rounded-glass border border-white/20 p-4 bg-gradient-to-b from-white/10 to-white/5" role="dialog" aria-modal="true" aria-label="Batch upload">
            <div className="flex items-center justify-between">
              <div className="font-semibold text-sm">Batch upload (Black)</div>
              <button className="text-sm opacity-70 hover:opacity-100" onClick={()=> setBatchOpen(false)} aria-label="Close batch">✕</button>
            </div>
            <div className="mt-3 text-sm">
              <input type="file" multiple accept="video/*" onChange={(e)=> setBatchFiles(Array.from(e.target.files || []))} className="block w-full rounded bg-white/10 px-3 py-2 border border-white/20" />
              <p className="text-xs text-white/60 mt-1">Select multiple long videos. We'll process them one by one with your current settings.</p>
            </div>
            {batchFiles.length > 0 && (
              <ul className="mt-3 space-y-2 max-h-48 overflow-auto pr-1">
                {batchFiles.map((f, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 text-sm">
                    <div className="flex-1 truncate">{f.name}</div>
                    <div className="w-40">
                      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div className={`h-full bg-gradient-to-r from-fuchsia-400 to-cyan-400`} style={{ width: `${batchPercents[i] || 0}%` }} />
                      </div>
                    </div>
                    <div className="w-10 text-right text-xs opacity-70">{batchPercents[i] ? `${batchPercents[i]}%` : ''}</div>
                  </li>
                ))}
              </ul>
            )}
            {batchLogTail && (
              <pre className="mt-2 max-h-28 overflow-auto whitespace-pre-wrap text-[11px] leading-snug text-white/75 p-3 glass rounded-glass border border-white/10" aria-label="Batch job logs">{batchLogTail}</pre>
            )}
            <div className="mt-4 flex gap-2 text-sm">
              <button disabled={!batchFiles.length || batchBusy} className="rounded-full bg-white text-black px-3 py-1 disabled:opacity-50" onClick={startBatch} aria-label="Start batch">{batchBusy ? `Processing ${batchIndex+1}/${batchFiles.length}` : 'Start batch'}</button>
              <button disabled={batchBusy} className="rounded-full border border-white/30 px-3 py-1" onClick={()=> setBatchOpen(false)} aria-label="Close">Close</button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}

function labelFor(a: 'subtitles' | 'smart_cuts' | 'voiceover') {
  switch (a) {
    case 'subtitles': return 'Auto Subtitles'
    case 'smart_cuts': return 'Smart Cuts'
    case 'voiceover': return 'AI Voiceover'
  }
}

function prettyTemplate(t: 'neon'|'clean'|'boxed'|'minimal') {
  return t.charAt(0).toUpperCase() + t.slice(1)
}

function FeatureCard({ emoji, title, tooltip, selected, onClick, onKeyDown, longPressMs = 520, glow = 'normal', buttonRing = false }: { emoji: string; title: string; tooltip?: string; selected?: boolean; onClick?: ()=>void; onKeyDown?: (e: React.KeyboardEvent)=>void; longPressMs?: number; glow?: 'normal'|'pro'|string; buttonRing?: boolean }) {
  const holdRef = useRef<number | null>(null)
  const firedRef = useRef(false)
  const [hint, setHint] = useState<string | null>(null)
  const ringClass = buttonRing ? 'ring-2 ring-fuchsia-300/60' : ''
  const glowClass = glow === 'pro' ? 'shadow-[0_0_24px_6px] shadow-fuchsia-400/30' : 'shadow-glow'
  return (
    <button type="button" onClick={onClick} onKeyDown={onKeyDown}
      onPointerDown={()=>{ firedRef.current=false; holdRef.current = window.setTimeout(()=>{ firedRef.current=true; setHint('Hold to see more…'); try { (navigator as any).vibrate?.(8) } catch {} }, longPressMs) }}
      onPointerUp={()=>{ if (holdRef.current) window.clearTimeout(holdRef.current); holdRef.current=null; setHint(null) }}
      onPointerLeave={()=>{ if (holdRef.current) window.clearTimeout(holdRef.current); holdRef.current=null; setHint(null) }}
      className={`relative glass rounded-glass p-4 flex items-center gap-3 hover:bg-white/10 transition text-left border focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/70 ${selected? 'border-fuchsia-400/60 '+glowClass : 'border-white/10'} ${ringClass}`}
      aria-pressed={selected}
      role="radio"
      aria-checked={selected}
      aria-label={title}
      title={tooltip || title}
    >
      <div className="text-xl">{emoji}</div>
      <div className="text-sm font-medium">{title}</div>
      {hint && <div className="absolute -top-2 right-2 text-[11px] bg-white text-black rounded-full px-2 py-0.5">{hint}</div>}
    </button>
  )
}

function TemplateCard({ label, code, selected, onClick, onKeyDown, glow = 'normal', buttonRing = false }: { label: string; code: 'neon'|'clean'|'boxed'|'minimal'; selected?: boolean; onClick?: ()=>void; onKeyDown?: (e: React.KeyboardEvent)=>void; glow?: 'normal'|'pro'|string; buttonRing?: boolean }) {
  const ringClass = buttonRing ? 'ring-2 ring-cyan-300/60' : ''
  const glowClass = glow === 'pro' ? 'shadow-[0_0_24px_6px] shadow-cyan-400/30' : 'shadow-glow'
  return (
    <button type="button" onClick={onClick} onKeyDown={onKeyDown}
      className={`relative glass rounded-glass p-4 text-left border transition group overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/70
      ${selected? 'border-cyan-400/60 '+glowClass : 'border-white/10 hover:bg-white/10'} ${ringClass}`}
      aria-pressed={selected}
      role="radio"
      aria-checked={selected}
      aria-label={`${label} template`}
    >
      {/* aurora glow */}
      <span className={`pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition bg-gradient-to-r from-fuchsia-500/15 via-cyan-400/10 to-emerald-400/15 blur-2xl`} />
      <div className="flex items-center justify-between relative">
        <div className="text-sm font-medium">{label}</div>
        <div className={`w-2.5 h-2.5 rounded-full ${selected? 'bg-cyan-300 shadow-[0_0_10px_3px] shadow-cyan-400/60' : 'bg-white/30'}`} />
      </div>
      <div className="mt-1 text-[11px] uppercase tracking-wider text-white/50">{code}</div>
    </button>
  )
}

function ProgressPill({ status, percent, logTail, onRetry, onDismiss }: { status: 'queued'|'running'|'done'|'error'; percent?: number; logTail?: string; onRetry?: ()=>void; onDismiss?: ()=>void }) {
  const isDone = status === 'done'
  const isError = status === 'error'
  return (
    <div className="fixed left-1/2 -translate-x-1/2 bottom-6 z-40">
      <div className={`glass rounded-full px-5 py-3 flex items-center gap-3 border bg-gradient-to-r 
        ${isDone? 'from-emerald-400/20 to-cyan-400/20 border-emerald-300/40' : isError? 'from-rose-500/20 to-fuchsia-500/20 border-rose-300/40' : 'from-fuchsia-500/15 to-cyan-400/15 border-white/20'}`}
        aria-live="polite"
      >
        {!isDone && !isError && <Spinner />}
        {isDone && <span className="text-emerald-300">✓</span>}
        {isError && <span className="text-rose-300">⚠</span>}
        <div className="text-sm">
          {isDone && 'Processing complete. Tap to view your Reels.'}
          {isError && 'Processing failed. Check logs below and try again.'}
          {!isDone && !isError && (
            <span>
              Processing… {typeof percent === 'number' ? `${percent}%` : ''} <span className="text-white/60">(this can take a minute)</span>
            </span>
          )}
        </div>
        {isDone && (
          <Link href="/reels" className="ml-2 rounded-full bg-white text-black text-sm px-3 py-1" aria-label="View Reels">
            View Reels
          </Link>
        )}
        {!isDone && (
          <>
            <button onClick={onRetry} className="ml-1 rounded-full border border-white/30 px-3 py-1 text-xs hover:bg-white/10" aria-label="Retry job">Retry</button>
            <button onClick={onDismiss} className="rounded-full border border-white/30 px-3 py-1 text-xs hover:bg-white/10" aria-label="Dismiss">Dismiss</button>
          </>
        )}
      </div>
      {/* Collapsible log tail for power users */}
      {logTail && !isDone && !isError && (
        <pre className="mt-2 max-h-28 w-[80vw] md:w-[520px] overflow-auto whitespace-pre-wrap text-[11px] leading-snug text-white/70 p-3 glass rounded-glass border border-white/10" aria-label="Job logs">{logTail}</pre>
      )}
    </div>
  )
}

function Spinner() {
  return (
    <span className="inline-block w-4 h-4 rounded-full border-2 border-white/50 border-t-transparent animate-spin" aria-hidden />
  )
}

function SmartCutsTips({ value, onChange }: { value: { silence: boolean; filler: boolean; deadAir: boolean; jumpCut: boolean }; onChange: (v: { silence: boolean; filler: boolean; deadAir: boolean; jumpCut: boolean }) => void }) {
  const Chip = ({ k, label }: { k: keyof typeof value; label: string }) => {
    const active = value[k]
    return (
      <button type="button" onClick={()=> onChange({ ...value, [k]: !active })} className={`text-xs rounded-full px-3 py-1 border transition ${active? 'bg-white text-black border-white/0' : 'border-white/30 hover:bg-white/10'}`} aria-pressed={active} aria-label={label}>
        {label}
      </button>
    )
  }
  return (
    <section className="-mt-2">
      <h3 className="text-xs uppercase tracking-wider text-white/60 mb-2">Trim suggestions</h3>
      <div className="flex flex-wrap gap-2">
        <Chip k="silence" label="Silence" />
        <Chip k="filler" label="Filler (um/uh)" />
        <Chip k="deadAir" label="Dead-air" />
        <Chip k="jumpCut" label="Smart jump-cuts" />
      </div>
    </section>
  )
}
