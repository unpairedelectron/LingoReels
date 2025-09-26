// In production, replace with database
export const jobStore: Record<string, { status: 'queued' | 'running' | 'done' | 'error'; percent?: number; logTail?: string }> = {}
