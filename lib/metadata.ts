export type ClipUpdate = {
  file: string
  title?: string
  hashtags?: string[]
  caption?: string
  creator?: string
}

export async function updateMetadata(id: string, payload: { creator?: string; clips?: ClipUpdate[] }) {
  const res = await fetch('/api/metadata', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, ...payload })
  })
  if (!res.ok) {
    let msg = 'Failed to update metadata'
    try {
      const data = await res.json()
      msg = data?.error || msg
    } catch {}
    throw new Error(msg)
  }
  return res.json()
}
