import fs from 'fs'

export interface TranscriptSegment { start: number; end: number; text: string }
export interface Clip { start: number; end: number; text: string }
export interface SmartTips { silence?: boolean; filler?: boolean; deadAir?: boolean; jumpCut?: boolean }

// Helper: strip common filler words (English + Hinglish/Hindi) when enabled
function stripFiller(text: string): string {
  const fillers = [
    'uh', 'um', 'erm', 'hmm', 'like', 'you know', 'basically', 'actually', 'literally', 'i mean', 'sort of', 'kind of',
    'acha', 'accha', 'na', 'matlab', 'yaani', 'toh', 'haan', 'hain na', 'hai na', 'yaar'
  ]
  const pattern = new RegExp(`(^|\\n|\\s)(${fillers.map(f=>f.replace(/[-/\\^$*+?.()|[\]{}]/g,'\\$&')).join('|')})(?=$|\\s|[.,!?।…])`, 'gi')
  return text
    .replace(pattern, (m, p1) => p1 || ' ')
    .replace(/\\s{2,}/g, ' ')
    .trim()
}

// Simple heuristic: merge segments to 20–35s windows, prefer punctuation ends
// Enhanced: respect SmartTips for silence/deadAir jump splitting and filler stripping
export function pickClips(segments: TranscriptSegment[], min = 20, max = 35, tips?: SmartTips): Clip[] {
  const clips: Clip[] = []
  let cur: Clip | null = null
  let lastEnd = 0
  // Gap threshold (seconds) beyond which we consider a jump cut if enabled
  const gapThreshold = (tips?.silence || tips?.deadAir) ? 0.8 : 2.0

  const pushCur = () => {
    if (!cur) return
    // optional filler stripping
    const txt = tips?.filler ? stripFiller(cur.text) : cur.text
    const cleaned: Clip = { start: cur.start, end: cur.end, text: txt }
    const dur = cleaned.end - cleaned.start
    if (dur >= Math.min(10, min)) clips.push(cleaned)
    cur = null
  }

  for (const s of segments) {
    // If we see a big silence gap and jumpCut is allowed, close current clip early
    const gap = lastEnd ? Math.max(0, s.start - lastEnd) : 0
    if (cur && tips?.jumpCut && gap > gapThreshold && (cur.end - cur.start) >= Math.min(10, min)) {
      // finalize current clip on jump
      pushCur()
    }

    if (!cur) cur = { start: s.start, end: s.end, text: s.text }
    else { cur.end = s.end; cur.text += ' ' + s.text }

    lastEnd = s.end

    const dur = cur.end - cur.start
    const goodEnd = /[.!?।]/.test(cur.text.trim().slice(-1))
    if (dur >= min && (dur >= max || goodEnd)) {
      pushCur()
      if (clips.length >= 5) break
    }
  }
  if (cur && clips.length < 5 && cur.end - cur.start >= min) pushCur()
  return clips.slice(0, 5)
}

function wrapForSrt(text: string, max = 38): string {
  // Normalize whitespace
  const clean = text.replace(/\s+/g, ' ').trim()
  if (!clean) return ''
  const words = clean.split(' ')
  const lines: string[] = ['']
  for (const w of words) {
    const cur = lines[lines.length - 1]
    if ((cur + (cur ? ' ' : '') + w).length <= max) {
      lines[lines.length - 1] = cur ? cur + ' ' + w : w
    } else if (lines.length < 2) {
      lines.push(w)
    } else {
      // If already two lines, append to last respecting max by hyphenation/punctuation
      if (/[-–—]/.test(w) && (cur + '-' ).length < max) {
        lines[lines.length - 1] = cur + '-'
      }
      lines[lines.length - 1] += (lines[lines.length - 1] ? ' ' : '') + w
    }
  }
  // Punctuation-aware rebalance to avoid widows/orphans
  if (lines.length === 2) {
    const [a, b] = lines
    if (b.length <= 5 && a.split(' ').length > 2) {
      const parts = a.split(' ')
      const moved = parts.pop()!
      lines[0] = parts.join(' ')
      lines[1] = (moved + ' ' + b).trim()
    }
    // If first line ends poorly, try moving last word to next if it helps balance
    if (!/[.!؟?،،।,…]$/.test(lines[0]) && lines[0].length > max * 0.8 && lines[1].length < max * 0.6) {
      const parts = lines[0].split(' ')
      const moved = parts.pop()!
      lines[0] = parts.join(' ')
      lines[1] = (moved + ' ' + lines[1]).trim()
    }
  }
  return lines.join('\n')
}

export function writeSrt(clips: Clip[], basePath: string) {
  fs.writeFileSync(basePath, clips.map((c, i) => {
    const wrapped = wrapForSrt(c.text)
    return `${i+1}\n${fmt(c.start)} --> ${fmt(c.end)}\n${wrapped}\n`
  }).join('\n'))
}

function fmt(sec: number) {
  const h = Math.floor(sec/3600).toString().padStart(2,'0')
  const m = Math.floor(sec%3600/60).toString().padStart(2,'0')
  const s = Math.floor(sec%60).toString().padStart(2,'0')
  const ms = Math.floor((sec%1)*1000).toString().padStart(3,'0')
  return `${h}:${m}:${s},${ms}`
}
