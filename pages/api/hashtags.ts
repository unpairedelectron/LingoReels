import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import OpenAI from 'openai'

const Body = z.object({
  text: z.string().min(1),
  locale: z.string().default('en-IN').optional(),
})

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  const parsed = Body.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten().formErrors.join('; ') })
  const { text, locale } = parsed.data

  const key = process.env.OPENAI_API_KEY
  if (!key) {
    // Fallback suggestions if no key
    return res.status(200).json({ hashtags: ['#lingoreels','#ai','#reels','#hindi','#english'] })
  }

  try {
    const client = new OpenAI({ apiKey: key })
    const sys = `You are a hashtags assistant for a bilingual Indian short-video app. Given a transcript or title, return 6-10 relevant, platform-ready hashtags. Use Hinglish if locale is en-IN; Hindi if hi-IN. Avoid spaces, punctuation except #, and duplicates. Output strict JSON: {"hashtags":["#..."]}`
    const r = await client.chat.completions.create({
      model: process.env.TITLE_MODEL || 'gpt-4o-mini',
      temperature: 0.6,
      messages: [
        { role: 'system', content: sys },
        { role: 'user', content: `${locale || 'en-IN'}\n\n${text.slice(0, 800)}` }
      ]
    })
    const content = r.choices?.[0]?.message?.content || ''
    const jsonMatch = content.match(/\{[\s\S]*\}$/)
    const parsedOut = JSON.parse(jsonMatch ? jsonMatch[0] : content)
    const hashtags = Array.isArray(parsedOut.hashtags) ? parsedOut.hashtags.map((s: any)=> String(s)).filter(Boolean).slice(0, 10) : []
    return res.status(200).json({ hashtags })
  } catch (e: any) {
    return res.status(200).json({ hashtags: ['#lingoreels','#trending','#india','#learn','#bilingual'] })
  }
}
