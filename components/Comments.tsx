"use client"
import { useEffect, useMemo, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'

export type Comment = { id: string; user: string; text: string; lang?: 'en'|'hi' }

export function Comments({ open, onClose }: { open: boolean; onClose: ()=>void }) {
  const [lang, setLang] = useState<'en'|'hi'>('en')
  const [input, setInput] = useState('')
  const [items, setItems] = useState<Comment[]>([])
  const boxRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setItems([
      { id: '1', user: '@neha', text: 'Loved the bilingual captions!', lang: 'en' },
      { id: '2', user: '@arjun', text: 'बहुत बढ़िया कट्स!', lang: 'hi' },
      { id: '3', user: '@meera', text: 'Beat drop at 0:12 is fire 🔥', lang: 'en' },
    ])
  }, [])

  const filtered = useMemo(() => items.filter(i => i.lang === lang), [items, lang])

  const add = () => {
    const id = Math.random().toString(36).slice(2)
    setItems(prev => [{ id, user: '@you', text: input || '👏', lang }, ...prev])
    setInput('')
    setTimeout(() => boxRef.current?.scrollTo({ top: 0, behavior: 'smooth' }), 0)
  }

  // ESC to close and focus trap when open
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    // Focus first focusable
    const root = panelRef.current
    const q = 'a,button,input,select,textarea,[tabindex]:not([tabindex="-1"])'
    const nodes = root ? Array.from(root.querySelectorAll<HTMLElement>(q)) : []
    nodes[0]?.focus()
    const onTrap = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !root) return
      const els = Array.from(root.querySelectorAll<HTMLElement>(q)).filter(el => !el.hasAttribute('disabled'))
      if (els.length === 0) return
      const first = els[0]
      const last = els[els.length-1]
      if (e.shiftKey) {
        if (document.activeElement === first) { e.preventDefault(); last.focus() }
      } else {
        if (document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    root?.addEventListener('keydown', onTrap as any)
    return () => {
      window.removeEventListener('keydown', onKey)
      root?.removeEventListener('keydown', onTrap as any)
    }
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          initial={{ opacity: 0, x: 40 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 40 }}
          transition={{ duration: .22 }}
          className="absolute right-3 top-3 bottom-3 w-80 glass rounded-glass p-3 flex flex-col"
          role="dialog"
          aria-modal="true"
          aria-label="Comments"
          ref={panelRef}
        >
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold">Comments</div>
            <div className="flex items-center gap-2">
              <button onClick={()=>setLang('en')} className={`text-xs px-2 py-1 rounded-full ${lang==='en'?'bg-white text-black':'bg-white/10'}`} aria-label="English comments">EN</button>
              <button onClick={()=>setLang('hi')} className={`text-xs px-2 py-1 rounded-full ${lang==='hi'?'bg-white text-black':'bg-white/10'}`} aria-label="Hindi comments">HI</button>
              <button onClick={onClose} className="text-white/70 hover:text-white" aria-label="Close comments">✕</button>
            </div>
          </div>

          <div ref={boxRef} className="mt-2 overflow-y-auto space-y-2 pr-1">
            <AnimatePresence initial={false}>
              {filtered.map(c => (
                <motion.div key={c.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="glass rounded-xl p-2">
                  <div className="text-xs text-white/70">{c.user}</div>
                  <div className="text-sm">{c.text}</div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>

          <div className="mt-auto flex items-center gap-2 pt-2">
            <input value={input} onChange={e=>setInput(e.target.value)} placeholder={lang==='en'?'Add a comment…':'टिप्पणी जोड़ें…'} className="flex-1 bg-white/10 rounded px-2 py-1 text-sm outline-none" aria-label="Comment" />
            <button onClick={add} className="rounded bg-white text-black px-3 py-1 text-sm" aria-label="Send comment">Send</button>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  )
}
