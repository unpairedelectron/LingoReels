import NextAuth from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'
import { compare } from 'bcrypt'
import { z } from 'zod'

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
})

// Demo user hash for password "password"
const DEMO_EMAIL = 'user@example.com'
const DEMO_HASH = '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZ8YxTon9VHtVxo2m6yAqS0Qy.W4Ga'

const authConfig = {
  providers: [
    CredentialsProvider({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(raw) {
        // Zod validation
        const { email, password } = loginSchema.parse(raw)
        if (email.toLowerCase() !== DEMO_EMAIL) return null
        try {
          const ok = await compare(password, DEMO_HASH)
          if (!ok) return null
          return { id: '1', email: DEMO_EMAIL }
        } catch {
          return null
        }
      },
    }),
  ],
  session: { strategy: 'jwt' },
  pages: { signIn: '/login' },
  callbacks: {
    async jwt({ token, user }: { token: any; user?: any }) {
      if (user) token.id = user.id
      return token
    },
    async session({ session, token }: { session: any; token: any }) {
      if (session.user && token?.id) session.user.id = token.id
      return session
    },
  },
} as const

// v4 style handler export (previous code used v5 pattern causing undefined handlers & runtime error)
const handler = NextAuth(authConfig as any)
export { handler as GET, handler as POST }
