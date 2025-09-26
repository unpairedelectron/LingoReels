import fs from 'fs'
import path from 'path'
import ffmpeg from 'fluent-ffmpeg'
import OpenAI from 'openai'
import { fileURLToPath } from 'url'
import { v4 as uuidv4 } from 'uuid'
import { pickClips, writeSrt } from '../lib/clipper.ts'
import { createHmac } from 'crypto'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const OPENAI_API_KEY = process.env.OPENAI_API_KEY
if (!OPENAI_API_KEY) {
  console.error('OPENAI_API_KEY missing')
  process.exit(1)
}

const outDir = process.env.OUTPUT_DIR || path.join(process.cwd(), 'output')
fs.mkdirSync(outDir, { recursive: true })

const client = new OpenAI({ apiKey: OPENAI_API_KEY })

async function extractAudio(inputPath, audioPath) {
  console.log('Extracting audio...')
  return new Promise((resolve, reject) => {
    if (fs.existsSync(audioPath)) return resolve()
    ffmpeg(inputPath).noVideo().audioCodec('aac').save(audioPath)
      .on('end', resolve).on('error', reject)
  })
}

// New: optionally trim the source before any processing
async function trimSource(inputPath, start, end, outPath) {
  console.log(`Trimming source ${start}s → ${end}s ...`)
  return new Promise((resolve, reject) => {
    const dur = Math.max(1, end - start)
    ffmpeg(inputPath)
      .setStartTime(start)
      .setDuration(dur)
      .outputOptions(['-c:v copy','-c:a copy'])
      .save(outPath)
      .on('end', resolve).on('error', reject)
  })
}

async function transcribe(audioPath) {
  console.log('Transcribing with Whisper...')
  const file = fs.createReadStream(audioPath)
  const tr = await client.audio.transcriptions.create({
    file,
    model: 'whisper-1',
    response_format: 'verbose_json',
    timestamp_granularities: ['segment']
  })
  const segments = tr.segments?.map(s => ({ start: s.start, end: s.end, text: s.text })) || []
  return segments
}

async function translateLines(lines, target) {
  const prompt = `Translate to ${target} keeping meaning, short lines for subtitles. Return only text.`
  const res = await client.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      { role: 'system', content: prompt },
      { role: 'user', content: lines.join('\n') }
    ],
    temperature: 0.2
  })
  return (res.choices[0].message.content || '').split('\n')
}

async function tts(text, langCode, outPath) {
  const voice = process.env[`TTS_VOICE_${langCode.toUpperCase()}`] || process.env.HINDI_TTS_VOICE || 'alloy'
  const model = process.env.TTS_MODEL || process.env.HINDI_TTS_MODEL || 'tts-1'
  const format = 'mp3'
  if (fs.existsSync(outPath)) return
  console.log(`Generating TTS for ${langCode}...`)
  const speech = await client.audio.speech.create({ model, voice, input: text, format })
  const buf = Buffer.from(await speech.arrayBuffer())
  fs.writeFileSync(outPath, buf)
}

async function muxAltAudios(clipPath, tracks) {
  // tracks: [{ path, lang, name }]
  if (!tracks.length) return
  const tmpOut = clipPath + '.alt.tmp.mp4'
  return new Promise((resolve, reject) => {
    let cmd = ffmpeg().input(clipPath)
    tracks.forEach(t => cmd = cmd.input(t.path))
    const map = ['-map 0:v:0']
    const md = []
    tracks.forEach((t, idx) => {
      map.push(`-map ${idx+1}:a:0`)
      md.push(`-metadata:s:a:${idx} language=${t.lang}`)
      md.push(`-metadata:s:a:${idx} title=${t.name}`)
    })
    cmd.outputOptions([...map, '-c:v copy', '-c:a aac', ...md])
      .save(tmpOut)
      .on('end', () => { try { fs.renameSync(tmpOut, clipPath); resolve() } catch (e) { reject(e) } })
      .on('error', reject)
  })
}

async function exportClip(inputPath, start, end, outPath) {
  return new Promise((resolve, reject) => {
    if (fs.existsSync(outPath)) return resolve()
    ffmpeg(inputPath)
      .setStartTime(start)
      .setDuration(end - start)
      .videoCodec('libx264')
      .audioCodec('aac')
      .outputOptions(['-preset veryfast','-crf 23'])
      .save(outPath)
      .on('end', resolve).on('error', reject)
  })
}

async function extractCover(inputPath, tMid, outPath) {
  return new Promise((resolve, reject) => {
    if (fs.existsSync(outPath)) return resolve()
    ffmpeg(inputPath)
      .inputOptions([`-ss ${tMid}`])
      .outputOptions(['-frames:v 1','-q:v 2'])
      .save(outPath)
      .on('end', resolve).on('error', reject)
  })
}

async function ttsHindi(text, outPath) {
  const voice = process.env.HINDI_TTS_VOICE || 'alloy'
  const model = process.env.HINDI_TTS_MODEL || 'tts-1'
  const format = 'mp3'
  if (fs.existsSync(outPath)) return
  console.log('Generating Hindi TTS...')
  const speech = await client.audio.speech.create({ model, voice, input: text, format })
  const buf = Buffer.from(await speech.arrayBuffer())
  fs.writeFileSync(outPath, buf)
}

async function mixOrReplaceAudio(clipPath, ttsPath, mode = 'mix') {
  const tmpOut = clipPath + '.tmp.mp4'
  await new Promise((resolve, reject) => {
    const cmd = ffmpeg()
      .input(clipPath)
      .input(ttsPath)
    if (mode === 'replace') {
      cmd.outputOptions(['-map 0:v:0','-map 1:a:0','-c:v copy','-c:a aac','-shortest']).save(tmpOut)
    } else {
      cmd.complexFilter([
        { filter: 'volume', options: 0.7, inputs: '0:a', outputs: 'a0' },
        { filter: 'volume', options: 1.0, inputs: '1:a', outputs: 'a1' },
        { filter: 'amix', options: { inputs: 2, duration: 'shortest', dropout_transition: 2 }, inputs: ['a0','a1'], outputs: 'aout' }
      ]).outputOptions(['-map 0:v:0','-map [aout]','-c:v copy','-c:a aac']).save(tmpOut)
    }
      cmd.on('end', resolve).on('error', reject)
  })
  fs.renameSync(tmpOut, clipPath)
}

async function burnInSubtitles(inputPath, srtPath, outPath) {
  console.log('Burning-in subtitles...')
  return new Promise((resolve, reject) => {
    if (fs.existsSync(outPath)) return resolve()
    // High-contrast boxed captions suitable for mobile
    const style = "FontName=Arial,FontSize=34,PrimaryColour=&H00FFFFFF&,OutlineColour=&H80000000&,BorderStyle=3,Outline=4,Shadow=0,Alignment=2,MarginV=70"
    ffmpeg(inputPath)
      .videoFilters(`subtitles='${srtPath.replace(/\\/g,'/').replace(/:/g,'\\:')}:force_style=${style}`)
      .audioCodec('copy')
      .videoCodec('libx264')
      .outputOptions(['-preset veryfast','-crf 22'])
      .save(outPath)
      .on('end', resolve).on('error', reject)
  })
}

// New: AI title + hashtags generator (locale-aware)
async function generateTitleAndTags(text, locale = 'en') {
  try {
    const sys = `You are a short-video copywriter for a bilingual Indian audience. Given transcript text, create a catchy title (<= 60 chars) and 5-8 hashtags. Output strict JSON: {"title": "...", "hashtags": ["#..."]}. Prefer Hinglish blend for en locale, and Hindi for hi locale. Avoid punctuation at end of hashtags.`
    const res = await client.chat.completions.create({
      model: process.env.TITLE_MODEL || 'gpt-4o-mini',
      temperature: 0.5,
      messages: [
        { role: 'system', content: sys },
        { role: 'user', content: text.slice(0, 800) }
      ]
    })
    const content = res.choices?.[0]?.message?.content || ''
    const jsonMatch = content.match(/\{[\s\S]*\}$/)
    const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : content)
    const title = String(parsed.title || '').trim().slice(0, 60)
    const hashtags = Array.isArray(parsed.hashtags) ? parsed.hashtags.map(String).filter(Boolean).slice(0, 8) : []
    return { title, hashtags }
  } catch (e) {
    // Fallback to simple heuristic
    const title = text.trim().slice(0, 60)
    const hashtags = ['#lingoreels','#hindi','#english']
    return { title, hashtags }
  }
}

async function exportHls(inputPath, outDir, base) {
  const m3u8 = path.join(outDir, `${base}.m3u8`)
  const segs = path.join(outDir, `${base}_%03d.ts`)
  return new Promise((resolve, reject) => {
    if (fs.existsSync(m3u8)) return resolve()
    ffmpeg(inputPath)
      .outputOptions([
        '-profile:v', 'baseline',
        '-level', '3.0',
        '-start_number', '0',
        '-hls_time', '4',
        '-hls_list_size', '0',
        '-hls_segment_filename', segs,
        '-f', 'hls'
      ])
      .save(m3u8)
      .on('end', resolve).on('error', reject)
  })
}

async function triggerRevalidate(slugs) {
  if (!process.env.REVALIDATE_ENDPOINT) return
  const endpoint = process.env.REVALIDATE_ENDPOINT
  const legacySecret = process.env.REVALIDATE_SECRET
  const hmacSecret = process.env.REVALIDATE_HMAC_SECRET || ''
  const sign = (pathVal, tagVal = null) => {
    const qs = new URLSearchParams()
    if (pathVal) qs.set('path', pathVal)
    if (tagVal) qs.set('tag', tagVal)
    const url = `${endpoint}?${qs.toString()}`
    const headers = {}
    if (hmacSecret) {
      const ts = String(Date.now())
      const msg = `${pathVal || ''}|${tagVal || ''}|${ts}`
      const sig = createHmac('sha256', hmacSecret).update(msg).digest('hex')
      headers['x-signature'] = sig
      headers['x-timestamp'] = ts
    } else if (legacySecret) {
      // fallback for environments without HMAC
      const urlLegacy = `${url}&secret=${encodeURIComponent(legacySecret)}`
      return { url: urlLegacy, headers }
    }
    return { url, headers }
  }

  for (const slug of slugs) {
    try {
      const { url, headers } = sign(`/reels/${slug}`)
      await fetch(url, { method: 'POST', headers })
    } catch {}
  }
  try {
    const { url, headers } = sign('/sitemap.xml')
    await fetch(url, { method: 'POST', headers })
  } catch {}
  try {
    const { url, headers } = sign(null, 'reels')
    await fetch(url, { method: 'POST', headers })
  } catch {}
}

async function main() {
  const originalPath = process.argv[2] || path.join(process.cwd(), 'sample_videos', 'sample.mp4')
  if (!fs.existsSync(originalPath)) {
    console.error('Sample file missing:', originalPath)
    process.exit(1)
  }
  const id = process.env.JOB_ID || uuidv4()
  const workDir = path.join(outDir, id)
  fs.mkdirSync(workDir, { recursive: true })

  // optional trim stage
  const trimStart = Number(process.env.TRIM_START_SEC || '')
  const trimEnd = Number(process.env.TRIM_END_SEC || '')
  let sample = originalPath
  if (Number.isFinite(trimStart) && Number.isFinite(trimEnd) && trimEnd > trimStart) {
    const trimmed = path.join(workDir, 'source.trim.mp4')
    try { await trimSource(originalPath, Math.max(0, Math.floor(trimStart)), Math.max(1, Math.floor(trimEnd)), trimmed) ; sample = trimmed } catch (e) { console.warn('Pre-trim failed, continuing with original:', e?.message || e) }
  }

  const audioPath = path.join(workDir, 'audio.m4a')
  await extractAudio(sample, audioPath)

  const segments = await transcribe(audioPath)
  console.log('Segments:', segments.length)

  // SmartTips-aware clip window knobs
  let minDur = 20, maxDur = 35
  let tips = null
  try {
    tips = process.env.SMART_TIPS_JSON ? JSON.parse(process.env.SMART_TIPS_JSON) : null
    if (tips && tips.jumpCut) minDur = 12
    if (tips && tips.deadAir === false) maxDur = 32
    if (tips && tips.silence === false) minDur = Math.max(10, minDur - 2)
    console.log('SmartTips:', tips, '→ clip window', { minDur, maxDur })
  } catch {}

  const clips = pickClips(segments, minDur, maxDur, tips || undefined)
  console.log('Picked clips:', clips.length)

  // Translate to Hindi (once, used for SRT + optional TTS)
  const lines = clips.map(c => c.text)
  const hiLines = await translateLines(lines, 'Hindi')

  // Multi-language target list (guarded by UI caps); default to ['hi'] if enabled
  let targets = []
  try {
    targets = process.env.TARGET_LANGS_JSON ? JSON.parse(process.env.TARGET_LANGS_JSON) : []
    if (!Array.isArray(targets)) targets = []
    targets = targets.filter(x => typeof x === 'string')
  } catch { targets = [] }

  const metadata = {
    id,
    source: sample,
    createdAt: new Date().toISOString(),
    template: process.env.TEMPLATE || undefined,
    clips: []
  }

  const ttsMode = (process.env.HINDI_TTS_MODE || 'mix').toLowerCase()
  const enableTts = String(process.env.HINDI_TTS || '').toLowerCase() === 'true'

  // Export clips, subtitles, burn-in, cover art
  for (let i = 0; i < clips.length; i++) {
    const c = clips[i]
    const base = `clip_${i+1}`
    const clipPath = path.join(workDir, `${base}.mp4`)
    await exportClip(sample, c.start, c.end, clipPath)
    // HLS for raw clip
    try { await exportHls(clipPath, workDir, base) } catch (e) { console.warn('HLS gen failed:', e?.message || e) }

    // Optional base Hindi TTS mix/replace
    if (enableTts) {
      try {
        const ttsPath = path.join(workDir, `${base}.hi.tts.mp3`)
        await ttsHindi(hiLines[i] || '', ttsPath)
        await mixOrReplaceAudio(clipPath, ttsPath, ttsMode)
        // Regenerate HLS after audio change
        try { await exportHls(clipPath, workDir, base) } catch {}
      } catch (e) { console.warn('TTS failed:', e?.message || e) }
    }

    // Additional alternate language tracks (dubbing)
    const altTracks = []
    const altLangs = []
    for (const lang of targets) {
      try {
        // Translate line for this clip to target language
        const tl = await translateLines([c.text], lang)
        const line = Array.isArray(tl) ? tl[0] || '' : ''
        const tPath = path.join(workDir, `${base}.${lang}.tts.mp3`)
        await tts(line, lang, tPath)
        altTracks.push({ path: tPath, lang, name: lang.toUpperCase() })
      } catch (e) { console.warn('Alt TTS failed', lang, e?.message || e) }
    }
    try { await muxAltAudios(clipPath, altTracks) } catch (e) { console.warn('Mux alt tracks failed:', e?.message || e) }

    // Also export per-language audio variants (simple to switch via HLS)
    for (const t of altTracks) {
      try {
        const varMp4 = path.join(workDir, `${base}.${t.lang}.mp4`)
        await new Promise((resolve, reject) => {
          ffmpeg()
            .input(clipPath)
            .input(t.path)
            .outputOptions(['-map 0:v:0','-map 1:a:0','-c:v copy','-c:a aac','-shortest'])
            .save(varMp4)
            .on('end', resolve).on('error', reject)
        })
        try { await exportHls(varMp4, workDir, `${base}.${t.lang}`) } catch {}
        altLangs.push(t.lang)
      } catch (e) { console.warn('Per-lang variant failed', t.lang, e?.message || e) }
    }

    // Subtitles
    const srtPathEn = path.join(workDir, `${base}.en.srt`)
    if (!fs.existsSync(srtPathEn)) writeSrt([{...c}], srtPathEn)
    const srtPathHi = path.join(workDir, `${base}.hi.srt`)
    if (!fs.existsSync(srtPathHi)) {
      const dur = Math.max(1, Math.floor(c.end - c.start))
      const srt = `1\n00:00:00,000 --> 00:00:${String(dur).padStart(2,'0')},000\n${hiLines[i] || ''}\n`
      fs.writeFileSync(srtPathHi, srt)
    }

    // Burn-in
    if (process.env.BURN_IN_SUBS === 'true') {
      const outBurn = path.join(workDir, `${base}.burnin.mp4`)
      try { await burnInSubtitles(clipPath, srtPathEn, outBurn); console.log('Burn-in ready:', outBurn) } catch (e) { console.warn('Burn-in failed:', e?.message || e) }
      // HLS for burn-in variant
      try { await exportHls(outBurn, workDir, `${base}.burnin`) } catch (e) { console.warn('HLS burnin failed:', e?.message || e) }
    }

    // Cover art at multiple points
    const tStart = c.start + Math.min(1.5, Math.max(0.5, (c.end - c.start) * 0.1))
    const tMid = c.start + (c.end - c.start) / 2
    const tEnd = c.end - Math.min(1.5, Math.max(0.5, (c.end - c.start) * 0.1))
    const cover1 = path.join(workDir, `${base}.01.jpg`)
    const cover2 = path.join(workDir, `${base}.02.jpg`)
    const cover3 = path.join(workDir, `${base}.03.jpg`)
    try { await extractCover(sample, tStart, cover1) } catch (e) { console.warn('Cover1 failed:', e?.message || e) }
    try { await extractCover(sample, tMid, cover2) } catch (e) { console.warn('Cover2 failed:', e?.message || e) }
    try { await extractCover(sample, tEnd, cover3) } catch (e) { console.warn('Cover3 failed:', e?.message || e) }

    // AI title/hashtags
    let title = (c.text || '').trim().slice(0, 60)
    let hashtags = ['#lingoreels','#hindi','#english']
    try {
      const ai = await generateTitleAndTags(c.text, 'en')
      if (ai?.title) title = ai.title
      if (ai?.hashtags?.length) hashtags = ai.hashtags
    } catch {}

    metadata.clips.push({
      file: `${base}.mp4`,
      burninFile: fs.existsSync(path.join(workDir, `${base}.burnin.mp4`)) ? `${base}.burnin.mp4` : undefined,
      enSrt: `${base}.en.srt`,
      hiSrt: `${base}.hi.srt`,
      cover: `${base}.02.jpg`,
      covers: [`${base}.01.jpg`, `${base}.02.jpg`, `${base}.03.jpg`],
      start: c.start,
      end: c.end,
      text: c.text,
      title: title,
      creator: `@${id.slice(0,8)}`,
      hashtags: hashtags,
      caption: `${title} ${hashtags.join(' ')}`,
      altAudioLangs: altLangs.length ? altLangs : undefined,
    })
  }

  // Persist metadata
  const metaPath = path.join(workDir, 'metadata.json')
  try { fs.writeFileSync(metaPath, JSON.stringify(metadata, null, 2)) } catch {}

  console.log('Done. Output:', workDir)
  try {
    const slugs = metadata.clips.map(c => `${id}/${c.file}`.replace(/[\\/]/g,'--'))
    await triggerRevalidate(slugs)
  } catch {}
}

main().catch(e => { console.error(e); process.exit(1) })
