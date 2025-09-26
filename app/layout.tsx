import './globals.css'
import type { Metadata, Viewport } from 'next'
import { CosmicShell } from '@/components/CosmicShell'
import { Providers } from '../components/Providers'

const SITE = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'

export const metadata: Metadata = {
  title: 'LingoReels',
  description: 'Vernacular Shorts Studio',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  },
  metadataBase: new URL(SITE),
  twitter: { card: 'summary_large_image', title: 'LingoReels', description: 'Turn long videos into viral bilingual reels', images: ['/og.png'] },
  openGraph: { title: 'LingoReels', description: 'Turn long videos into viral bilingual reels', url: 'https://lingoreels.app', siteName: 'LingoReels', images: ['/og.png'] },
}

export const viewport: Viewport = {
  themeColor: '#0b0b14',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen text-white">
        <Providers>
          <CosmicShell>
            {children}
          </CosmicShell>
        </Providers>
      </body>
    </html>
  )
}
