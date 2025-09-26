# LingoReels

AI-powered Vernacular Shorts Studio. Turn long videos into viral bilingual reels.

Cosmic, glassmorphic, neon UI. TikTok-style immersive feed. Built with Next.js (App Router), Tailwind, Framer Motion, ffmpeg, and OpenAI.

## Features
- Immersive Reels UI with adaptive HLS streaming (hls.js) and neon progress
- Upload page with drag-and-drop, Smart Cuts 2.0 mini-timeline, preview, and batch (Black)
- Live job status via Server-Sent Events (SSE): percent + log tail
- Subtitles: English + Hindi (burn-in or external VTT)
- Multi-language dubbing (alt audio tracks + per-language HLS variants)
- Voiceover modes: mix (Consumer) and mix/replace (Black)
- Explore/Profile with a11y, micro-interactions, and orbit gallery
- Gamification badges and creator profile aura
- Portal-like transitions, reduced-motion support, keyboard navigation, focus rings
- Health checks for OpenAI and ffmpeg
- Security: rate-limited APIs, hardened headers, and path safety in downloads

## Requirements
- Node.js 18+ (Node 20 recommended)
- ffmpeg installed and in PATH
- OpenAI API key

## Quick Start (Development)
1) Copy env
   - cp .env.example .env.local (Windows: copy the file and edit)
   - Set OPENAI_API_KEY
2) Install deps
   - npm ci
3) Run dev server
   - npm run dev
4) Open http://localhost:3000

## Health Check
- GET /api/health: verifies OpenAI model access and ffmpeg availability.

## Production
- Build: npm run build && npm start
- Docker (with ffmpeg):
  - docker build -t lingoreels .
  - docker run -p 3000:3000 -e OPENAI_API_KEY=... lingoreels
- docker-compose:
  - docker compose up -d

## Environment Variables
See .env.example for the full list and defaults.
- OPENAI_API_KEY
- OUTPUT_DIR (default ./output)
- TTS_MODEL, HINDI_TTS_MODEL, HINDI_TTS_VOICE
- TTS_VOICE_HI/EN/ES/TA/TE
- DUB_LANGS_CONSUMER, DUB_LANGS_BLACK, MAX_LANGS_CONSUMER, MAX_LANGS_BLACK
- HEALTH_MODEL (default gpt-4o-mini)

## How it Works
- Upload: /api/upload (multipart/form-data)
- Process: /api/process -> spawns scripts/process-one.mjs (detached)
  - Whisper transcription, GPT translation, SmartCuts, TTS, HLS export
  - Writes metadata.json per job folder in OUTPUT_DIR
- Feed: /api/feed -> lists processed clips, exposes HLS URLs and alt audio language variants
- Reels: consumes the feed, supports audio language cycling and subtitles

## Accessibility
- Focus-visible rings, aria-labels, proper roles, ESC to close drawers
- Reduced motion respected; keyboard navigation (Up/Down)

## Security & Limits
- Upload/process APIs rate-limited per IP (in-memory)
- Download API validates path traversal
- Response headers: nosniff, referrer policy, permissions policy, frame options

## Known Limits / TODO
- In-memory rate limits (consider Redis for multi-instance)
- Local filesystem storage (consider S3/GCS + signed URLs)
- No auth/multi-tenant yet (add NextAuth or custom)
- Simple heuristics for Smart Cuts (ML-based later)
- Basic moderation and T&S pending

## License
Proprietary. © 2025 LingoReels.

## Production Ship Checklist (Weekend)

- Auth (NextAuth) with credentials allowlist for demo.
- Storage abstraction (FS/S3) for outputs and HLS.
- Moderation placeholder API to wire UX gates and flags.
- Analytics event endpoint with file sink.
- SEO/PWA: web manifest, icons, sitemap, social meta.
- Security headers: CSP, HSTS (toggle via ENABLE_HSTS).

### Environment

See `.env.example` for new variables.

### Auth

- Route protection via middleware. Default sign-in route: `/login`.
- Set CREATOR_EMAIL/CREATOR_PASS for creator (Black tier).
- Set USER_EMAIL/USER_PASS for consumer.

### Storage

- Set `STORAGE_DRIVER=s3` and AWS_* to proxy HLS through `/api/download` from S3.
- FS mode keeps writing to `OUTPUT_DIR`.

### Analytics

- POST `/api/analytics` with `{ event, props }` from the client.
- Writes newline-delimited JSON to `ANALYTICS_FILE` if set.

### Moderation

- POST `/api/moderate` with content metadata. Returns `flags`.
- Extend with external services later.

### SEO & PWA

- Manifest in `public/manifest.webmanifest` and icons in `public/icons`.
- Sitemap at `/sitemap.xml`.

### Security

- CSP added in `next.config.js`.
- Optionally enable HSTS with `ENABLE_HSTS=true` (HTTPS only).
