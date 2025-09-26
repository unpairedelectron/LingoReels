export type FetchOpts = RequestInit & { tags?: string[] }

// Server fetch helper that adds Next.js caching tags only on the server.
export async function serverFetch<T = any>(input: RequestInfo | URL, init?: FetchOpts): Promise<T> {
  const isServer = typeof window === 'undefined'
  const opts: any = { ...(init || {}) }
  if (isServer && init?.tags && (opts.next || true)) {
    opts.next = { ...(opts.next || {}), tags: init.tags }
  }
  const res = await fetch(input, opts)
  if (!res.ok) throw new Error(`Fetch failed: ${res.status}`)
  return res.json() as Promise<T>
}
