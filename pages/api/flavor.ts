import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'

const Body = z.object({ flavor: z.enum(['consumer','black']) })

type Flavor = 'consumer'|'black'

// Language catalog for UI labeling and voice hints
const LANGUAGE_CATALOG: Record<string, { label: string; voiceEnv: string }> = {
  hi: { label: 'Hindi',  voiceEnv: 'TTS_VOICE_HI' },
  en: { label: 'English', voiceEnv: 'TTS_VOICE_EN' },
  es: { label: 'Spanish', voiceEnv: 'TTS_VOICE_ES' },
  ta: { label: 'Tamil',   voiceEnv: 'TTS_VOICE_TA' },
  te: { label: 'Telugu',  voiceEnv: 'TTS_VOICE_TE' },
}

function readFlavor(req: NextApiRequest): Flavor {
  // Prefer Next.js parsed cookies; fallback to header parsing
  const fromCookies = (req as any).cookies?.app_flavor as Flavor | undefined
  if (fromCookies === 'consumer' || fromCookies === 'black') return fromCookies
  const raw = req.headers.cookie || ''
  const m = raw.match(/(?:^|; )app_flavor=([^;]+)/)
  const v = m ? decodeURIComponent(m[1]) : undefined
  return (v === 'black' || v === 'consumer') ? v : 'consumer'
}

function parseCsvEnv(name: string, fallback: string[], catalogKeys: string[]): string[] {
  const raw = process.env[name]
  if (!raw) return fallback
  const list = raw.split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
  const uniq = Array.from(new Set(list))
  return uniq.filter(c => catalogKeys.includes(c))
}

function numEnv(name: string, fallback: number, min = 1, max = 5): number {
  const v = Number(process.env[name])
  if (!Number.isFinite(v)) return fallback
  return Math.min(max, Math.max(min, Math.floor(v)))
}

function capabilitiesFor(flavor: Flavor) {
  const isBlack = flavor === 'black'
  const uiMicro = {
    longPressMs: isBlack ? 450 : 580,
    confettiPieces: isBlack ? 26 : 12,
    confettiDurationMs: isBlack ? 1100 : 850,
    hapticStrength: isBlack ? 16 : 10,
    glow: isBlack ? 'pro' : 'normal',
    buttonRing: isBlack,
  }

  // Dubbing caps from env with safe defaults
  const catalogKeys = Object.keys(LANGUAGE_CATALOG)
  const allowConsumer = parseCsvEnv('DUB_LANGS_CONSUMER', ['hi'], catalogKeys)
  const allowBlack = parseCsvEnv('DUB_LANGS_BLACK', ['hi','en','es','ta','te'], catalogKeys)
  const maxConsumer = numEnv('MAX_LANGS_CONSUMER', 1)
  const maxBlack = numEnv('MAX_LANGS_BLACK', 3)
  const allowedLanguages = isBlack ? allowBlack : allowConsumer
  const maxLanguages = isBlack ? maxBlack : maxConsumer
  const ttsModel = process.env.TTS_MODEL || process.env.HINDI_TTS_MODEL || 'tts-1'
  const voiceCatalog = Object.fromEntries(
    Object.entries(LANGUAGE_CATALOG).map(([code, meta]) => [
      code,
      {
        label: meta.label,
        // Expose default voice hint for UI (not a secret)
        defaultVoice: process.env[meta.voiceEnv as keyof NodeJS.ProcessEnv] || process.env.HINDI_TTS_VOICE || 'alloy',
      }
    ])
  )

  return {
    // Back-compat fields (already used by UI)
    advancedControls: isBlack,
    voiceoverModes: isBlack ? ['mix','replace'] as const : ['mix'] as const,
    batchUpload: isBlack,
    brandPresets: isBlack,
    bgmPlaceholder: true,

    // Newer, structured caps (non-breaking additions)
    voiceover: {
      modes: isBlack ? ['mix','replace'] as const : ['mix'] as const,
      studioMixControls: isBlack,
      languages: allowedLanguages,
      maxLanguages,
      dubbingAltTracks: isBlack,
      catalog: voiceCatalog,
      tts: { model: ttsModel },
    },
    smartCuts: {
      hints: isBlack,
      trimSuggestions: isBlack,
      haptics: true,
    },
    templates: {
      allowed: ['neon','clean','boxed','minimal'] as const,
      brandOverrides: isBlack,
    },
    uploads: {
      batch: isBlack,
      maxConcurrent: isBlack ? 3 : 1,
    },
    transitions: {
      portalMs: isBlack ? 0.28 : 0.22,
      respectReducedMotion: true,
    },
    ui: {
      microflows: uiMicro,
      respectReducedMotion: true,
    },
  }
}

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    const flavor = readFlavor(req)
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Vary', 'Cookie')
    return res.status(200).json({ ok: true, flavor, capabilities: capabilitiesFor(flavor) })
  }

  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const parsed = Body.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten().formErrors.join('; ') })

  const { flavor } = parsed.data
  const isProd = process.env.NODE_ENV === 'production'
  const cookie = `app_flavor=${encodeURIComponent(flavor)}; Path=/; Max-Age=31536000; SameSite=Lax${isProd ? '; Secure' : ''}`
  res.setHeader('Set-Cookie', cookie)
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Vary', 'Cookie')
  return res.status(200).json({ ok: true, flavor, capabilities: capabilitiesFor(flavor) })
}
