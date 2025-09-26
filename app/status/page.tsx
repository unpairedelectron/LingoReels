"use client"
import { useEffect, useState } from 'react'

export default function StatusPage() {
  const [health, setHealth] = useState<any>(null)
  const [status, setStatus] = useState<any>(null)
  const [version, setVersion] = useState<any>(null)

  useEffect(() => {
    fetch('/api/health').then(r=>r.json()).then(setHealth).catch(()=>{})
    fetch('/api/status').then(r=>r.json()).then(setStatus).catch(()=>{})
    fetch('/api/version').then(r=>r.json()).then(setVersion).catch(()=>{})
  }, [])

  return (
    <main className="min-h-[100svh] p-6 text-white bg-[radial-gradient(1200px_600px_at_50%_-10%,rgba(168,85,247,.25),transparent_60%),radial-gradient(900px_500px_at_110%_10%,rgba(59,130,246,.18),transparent_60%),#000]">
      <h1 className="text-2xl font-semibold">System Status</h1>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <Card title="OpenAI" ok={!!health?.model}>
          <div className="text-sm opacity-80">Model: {health?.model || '—'}</div>
          <div className="text-sm opacity-60">Base: {health?.baseURL || '—'}</div>
          {!health?.model && <div className="text-xs text-amber-300">{health?.message || health?.openaiError}</div>}
        </Card>
        <Card title="ffmpeg" ok={!!health?.ffmpeg?.ok}>
          <div className="text-sm opacity-80">{health?.ffmpeg?.version || '—'}</div>
          {!health?.ffmpeg?.ok && <div className="text-xs text-amber-300">{health?.ffmpeg?.error}</div>}
        </Card>
        <Card title="Build" ok>
          <div className="text-sm opacity-80">Version: {version?.version || '0.0.0'}</div>
          <div className="text-sm opacity-60">Env: {version?.env || '—'}</div>
        </Card>
      </div>

      <section className="mt-6">
        <h2 className="text-lg font-medium">Jobs & Feed</h2>
        <div className="mt-2 grid gap-4 sm:grid-cols-3">
          <Card title="Jobs">
            <div className="text-sm">running: {status?.jobs?.running ?? 0}</div>
            <div className="text-sm">done: {status?.jobs?.done ?? 0}</div>
            <div className="text-sm">error: {status?.jobs?.error ?? 0}</div>
          </Card>
          <Card title="Clips">
            <div className="text-sm">items: {status?.clips?.count ?? 0}</div>
          </Card>
          <Card title="Dubbing">
            <div className="text-sm">alt languages: {status?.clips?.altLangs ?? 0}</div>
          </Card>
        </div>
      </section>
    </main>
  )
}

function Card({ title, ok, children }: { title: string; ok?: boolean; children?: any }) {
  return (
    <div className="glass rounded-lg border border-white/10 p-4 bg-white/5">
      <div className="flex items-center justify-between">
        <h3 className="text-sm uppercase tracking-wider text-white/70">{title}</h3>
        {ok != null && (
          <span className={`h-2 w-2 rounded-full ${ok ? 'bg-emerald-400 shadow-[0_0_12px_rgba(16,185,129,.8)]' : 'bg-rose-400 shadow-[0_0_12px_rgba(244,63,94,.8)]'}`} />
        )}
      </div>
      <div className="mt-2 text-sm">
        {children}
      </div>
    </div>
  )
}
