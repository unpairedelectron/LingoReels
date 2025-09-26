import { NextResponse } from 'next/server'
import { z } from 'zod'
import { jobStore } from '../../../../lib/jobStore'
import dbConnect from '../../../../lib/mongodb'
import Job from '../../../../lib/models/Job'
import logger from '../../../../lib/logger'
import { getCache, setCache } from '../../../../lib/cache'
import * as Sentry from '@sentry/nextjs'

export const runtime = 'nodejs'

const jobIdSchema = z.string().uuid()

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  const validation = jobIdSchema.safeParse(id)
  if (!validation.success) {
    return NextResponse.json({ error: 'Invalid job ID' }, { status: 400 })
  }

  const cacheKey = `job:${id}`
  const cached = await getCache(cacheKey)
  if (cached) {
    return NextResponse.json(JSON.parse(cached))
  }

  try {
    await dbConnect()
    const job = await Job.findOne({ jobId: id })
    if (!job) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404 })
    }

    const data = {
      status: job.status,
      percent: job.percent,
      logTail: job.logTail,
    }

    // Cache for 30 seconds
    await setCache(cacheKey, JSON.stringify(data), 30)

    return NextResponse.json(data)
  } catch (error) {
    logger.error('Job fetch error:', error)
    Sentry.captureException(error) // Capture the error with Sentry
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
