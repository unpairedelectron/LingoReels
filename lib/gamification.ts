import { z } from 'zod'

export type EventType = 'like' | 'share' | 'edit' | 'upload' | 'watch' | 'comment'

const ProgressSchema = z.object({
  likes: z.number().int().nonnegative().default(0),
  shares: z.number().int().nonnegative().default(0),
  edits: z.number().int().nonnegative().default(0),
  uploads: z.number().int().nonnegative().default(0),
  watched: z.number().int().nonnegative().default(0),
  comments: z.number().int().nonnegative().default(0),
})
export type Progress = z.infer<typeof ProgressSchema>

export type Badge = {
  id: string
  title: string
  tier: 'bronze' | 'silver' | 'gold'
  unlocked: boolean
  hint: string
}

type Rule = { id: string; title: string; tier: Badge['tier']; hint: string; test: (p: Progress) => boolean }

const rules: Rule[] = [
  { id: 'first-like', title: 'First Like', tier: 'bronze', hint: 'Double-tap or hit the heart', test: (p) => p.likes >= 1 },
  { id: 'share-starter', title: 'Share Starter', tier: 'bronze', hint: 'Share any reel', test: (p) => p.shares >= 1 },
  { id: 'editor', title: 'Editor', tier: 'bronze', hint: 'Save an edit', test: (p) => p.edits >= 1 },
  { id: 'commenter', title: 'Commenter', tier: 'bronze', hint: 'Post a comment', test: (p) => p.comments >= 1 },
  { id: 'liker-10', title: 'Liker 10', tier: 'silver', hint: 'Like 10 reels', test: (p) => p.likes >= 10 },
  { id: 'sharer-5', title: 'Signal Booster', tier: 'silver', hint: 'Share 5 reels', test: (p) => p.shares >= 5 },
  { id: 'creator-i', title: 'Creator I', tier: 'silver', hint: 'Upload a video', test: (p) => p.uploads >= 1 },
  { id: 'watcher-25', title: 'Binge 25', tier: 'silver', hint: 'Watch 25 reels', test: (p) => p.watched >= 25 },
  { id: 'liker-50', title: 'Heartstorm', tier: 'gold', hint: 'Like 50 reels', test: (p) => p.likes >= 50 },
  { id: 'social-pro', title: 'Social Pro', tier: 'gold', hint: 'Share 20 reels', test: (p) => p.shares >= 20 },
]

const key = 'lingoreels:progress'

export function getProgress(): Progress {
  if (typeof window === 'undefined') return ProgressSchema.parse({})
  try {
    const raw = localStorage.getItem(key)
    const parsed = raw ? JSON.parse(raw) : {}
    return ProgressSchema.parse(parsed)
  } catch {
    return ProgressSchema.parse({})
  }
}

function setProgress(p: Progress) {
  if (typeof window === 'undefined') return
  try { localStorage.setItem(key, JSON.stringify(p)) } catch {}
}

export function listBadges(p: Progress): Badge[] {
  return rules.map(r => ({ id: r.id, title: r.title, tier: r.tier, hint: r.hint, unlocked: r.test(p) }))
}

export function addEvent(ev: EventType): { progress: Progress; unlocked: Badge[] } {
  const prev = getProgress()
  const p: Progress = { ...prev }
  if (ev === 'like') p.likes += 1
  if (ev === 'share') p.shares += 1
  if (ev === 'edit') p.edits += 1
  if (ev === 'upload') p.uploads += 1
  if (ev === 'watch') p.watched += 1
  if (ev === 'comment') p.comments += 1
  setProgress(p)
  const before = listBadges(prev).filter(b => b.unlocked).map(b => b.id)
  const after = listBadges(p).filter(b => b.unlocked)
  const newly = after.filter(b => !before.includes(b.id))
  return { progress: p, unlocked: newly }
}

export function addEventAnalytics(key: EventType) {
  const res = addEvent(key)
  try { fetch('/api/analytics', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ event: key, kind: 'badge_progress' }) }) } catch {}
  return res
}
