"use client"
import { useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'

export type HashtagAssistantProps = {
  text: string // source text to base suggestions on (title/description/transcript)
  locale?: string
  onPick?: (tag: string) => void // called when a chip is clicked
  inline?: boolean // inline compact layout
  copyOnPick?: boolean // copy tag to clipboard when picked
  className?: string
}

export function HashtagAssistant({ text, locale = 'en-IN', onPick, inline = true, copyOnPick = false, className }: HashtagAssistantProps) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [tags, setTags] = useState<string[]>([])
  const [justCopied, setJustCopied] = useState<string | null>(null)
  const reduced = useReducedMotion()

  const suggest = async () => {
    if (!text?.trim()) return
    setLoading(true); setError(null)
    try {
      const res = await fetch('/api/hashtags', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text.slice(0, 1000), locale }),
      })
      const json = await res.json()
      const list: string[] = Array.isArray(json?.hashtags) ? json.hashtags : []
      setTags(list)
    } catch (e: any) {
      setError(e?.message || 'Failed to fetch suggestions')
    } finally { setLoading(false) }
  }

  const pick = async (t: string) => {
    onPick?.(t)
    if (copyOnPick) {
      try { await navigator.clipboard.writeText(t); setJustCopied(t); window.setTimeout(()=> setJustCopied(null), 1200) } catch {}
    }
  }

  return (
    <div className={className}>
      <div className={`flex items-center gap-2 ${inline ? 'text-xs' : 'text-sm'}`}>
        <button type="button" onClick={suggest} disabled={!text?.trim() || loading}
          className={`rounded-full border px-3 py-1 ${loading ? 'opacity-70' : ''} border-white/25 bg-white/5 hover:bg-white/10`}
        >{loading ? 'Suggesting…' : 'Suggest hashtags'}</button>
        {error && <span className="text-rose-300/80">{error}</span>}
      </div>
      {!!tags.length && (
        <div className="mt-2 flex flex-wrap gap-2">
          {tags.map((t) => (
            <motion.button key={t} type="button" onClick={()=> pick(t)}
              whileHover={{ scale: reduced ? 1 : 1.06 }} whileTap={{ scale: reduced ? 1 : 0.94 }}
              className="px-2.5 py-1 rounded-full text-xs bg-gradient-to-r from-fuchsia-500/20 to-cyan-400/20 border border-white/15 hover:border-white/30 shadow-glow"
              title="Click to use"
            >{t}</motion.button>
          ))}
        </div>
      )}
      {justCopied && (
        <div className="mt-2 text-[11px] text-emerald-300">Copied {justCopied}</div>
      )}
    </div>
  )
}
