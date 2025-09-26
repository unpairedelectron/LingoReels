import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { writeFile, mkdir, unlink } from 'fs/promises'
import path from 'path'
import { randomUUID } from 'crypto'
import { jobStore } from '../../../lib/jobStore'
import { rateLimit } from '../../../lib/rateLimit'
import dbConnect from '../../../lib/mongodb'
import Job from '../../../lib/models/Job'
import logger from '../../../lib/logger'
import * as Sentry from '@sentry/nextjs'
import NodeClam from 'clamscan'

export const runtime = 'nodejs'

const uploadSchema = z.object({
  action: z.enum(['subtitles', 'smart_cuts', 'voiceover']),
  template: z.enum(['neon', 'clean', 'boxed', 'minimal']),
  voiceoverMode: z.enum(['mix', 'replace']).optional(),
  brandPreset: z.string().optional(),
  bgm: z.boolean().optional(),
  selectedLangs: z.array(z.string()).optional(),
  // file will be handled separately
})

const MAX_FILE_SIZE = 100 * 1024 * 1024 // 100MB
const ALLOWED_MIME_TYPES = ['video/mp4', 'video/avi', 'video/mov', 'video/mkv']

// In-memory job store (use DB or persistent storage in real app)
// const jobStore: Record<string, any> = {}

export async function POST(request: NextRequest) {
  // API Key validation
  const apiKey = request.headers.get('x-api-key')
  if (!apiKey || apiKey !== process.env.API_KEY) {
    return NextResponse.json({ error: 'Invalid API key' }, { status: 401 })
  }

  // Rate limiting: 5 uploads per hour per IP
  const ip = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown'
  const rateLimitResult = await rateLimit(`upload:${ip}`, 5, 60 * 60 * 1000) // 1 hour
  if (!rateLimitResult.allowed) {
    return NextResponse.json({ error: 'Rate limit exceeded', resetTime: rateLimitResult.resetTime }, { status: 429 })
  }

  try {
    const formData = await request.formData()
    const file = formData.get('file') as File | null

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 })
    }

    // Validate file
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: 'File too large' }, { status: 400 })
    }

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      return NextResponse.json({ error: 'Invalid file type' }, { status: 400 })
    }

    // Sanitize filename
    const sanitizedName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')

    // Parse other fields
    const action = formData.get('action') as string
    const template = formData.get('template') as string
    const voiceoverMode = formData.get('voiceoverMode') as string | null
    const brandPreset = formData.get('brandPreset') as string | null
    const bgm = formData.get('bgm') === 'true'
    const selectedLangsStr = formData.get('selectedLangs') as string | null
    const selectedLangs = selectedLangsStr ? JSON.parse(selectedLangsStr) : []

    const validation = uploadSchema.safeParse({
      action,
      template,
      voiceoverMode: voiceoverMode || undefined,
      brandPreset: brandPreset || undefined,
      bgm,
      selectedLangs,
    })

    if (!validation.success) {
      return NextResponse.json({ error: 'Invalid input', details: validation.error.errors }, { status: 400 })
    }

    // Generate job ID
    const jobId = randomUUID()

    // Save file to temp location (in production, use cloud storage)
    const uploadDir = path.join(process.cwd(), 'uploads')
    await mkdir(uploadDir, { recursive: true })
    const filePath = path.join(uploadDir, `${jobId}_${sanitizedName}`)
    const buffer = Buffer.from(await file.arrayBuffer())
    await writeFile(filePath, buffer)

    // Malware scan
    try {
      const clamscan = await new NodeClam().init({
        clamdscan: {
          host: process.env.CLAMAV_HOST || 'localhost',
          port: parseInt(process.env.CLAMAV_PORT || '3310'),
        },
      })
      const { isInfected, viruses } = await clamscan.scanFile(filePath)
      if (isInfected) {
        await unlink(filePath)
        logger.warn('Malware detected in upload:', viruses)
        return NextResponse.json({ error: 'File contains malware', viruses }, { status: 400 })
      }
    } catch (scanError) {
      logger.error('Malware scan failed:', scanError)
      // In production, decide whether to allow upload or not
      // For now, allow but log
    }

    // Connect to DB and save job
    await dbConnect()
    const job = new Job({
      jobId,
      status: 'queued',
      filePath,
      action: validation.data.action,
      template: validation.data.template,
      voiceoverMode: validation.data.voiceoverMode,
      brandPreset: validation.data.brandPreset,
      bgm: validation.data.bgm,
      selectedLangs: validation.data.selectedLangs,
    })
    await job.save()

    // Update in-memory store
    jobStore[jobId] = { status: 'queued' }

    // Simulate processing (in real app, use a queue)
    setTimeout(async () => {
      jobStore[jobId] = { status: 'running', percent: 0 }
      await Job.findOneAndUpdate({ jobId }, { status: 'running', percent: 0 })
      setTimeout(async () => {
        jobStore[jobId] = { status: 'done', percent: 100 }
        await Job.findOneAndUpdate({ jobId }, { status: 'done', percent: 100 })
      }, 5000) // simulate 5s processing
    }, 1000)

    return NextResponse.json({ jobId, message: 'Upload successful, processing started' })
  } catch (error) {
    logger.error('Upload error:', error)
    Sentry.captureException(error) // Capture error in Sentry
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
