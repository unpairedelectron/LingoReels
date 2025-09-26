"use client"
import { useEffect, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'

export function SearchBar() {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<{title?: string; creator?: string; id: string}[]>([])

  useEffect(() => { fetch('/api/feed').then(r=>r.json()).then(d=> setItems(d.items || [])).catch(()=>{}) }, [])

  const suggestions = useMemo(() => {
    const v = q.trim().toLowerCase()
    if (!v) return [] as typeof items
    return items.filter((it: any) =>
      (it.title || '').toLowerCase().includes(v) ||
      (it.creator || '').toLowerCase().includes(v) ||
      (Array.isArray(it.hashtags)? it.hashtags.join(' ').toLowerCase().includes(v) : false)
    ).slice(0, 6)
  }, [q, items])

  return (
    <div className="relative hidden md:block w-80">
      <div className="glass rounded-full flex items-center gap-2 px-3 py-1.5">
        <span className="text-white/70">🔎</span>
        <input
          value={q}
          onChange={e=>{ setQ(e.target.value); setOpen(true) }}
          onFocus={()=>setOpen(true)}
          onBlur={()=> setTimeout(()=> setOpen(false), 120)}
          placeholder="Search creators, titles, #tags"
          className="bg-transparent outline-none placeholder:text-white/50 text-sm w-full"
        />
      </div>
      <AnimatePresence>
        {open && suggestions.length > 0 && (
          <motion.ul
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: .15 }}
            className="absolute mt-2 w-full glass rounded-glass p-2 text-sm z-30"
          >
            {suggestions.map((s) => (
              <li key={s.id} className="px-2 py-1.5 rounded hover:bg-white/10 cursor-pointer">
                <a href="/reels" className="flex items-center justify-between">
                  <span className="truncate mr-3">{s.title || s.id}</span>
                  <span className="text-white/50 text-xs">{s.creator}</span>
                </a>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  )
}
