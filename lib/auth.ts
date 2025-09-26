import NextAuth from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'
import { compare } from 'bcrypt'
import { z } from 'zod'

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
})

const DEMO_EMAIL = 'user@example.com'
// bcrypt hash for "password"
const DEMO_HASH = '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZ8YxTon9VHtVxo2m6yAqS0Qy.W4Ga'

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    CredentialsProvider({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(raw) {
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
    async jwt({ token, user }) {
      if (user) token.id = user.id
      return token
    },
    async session({ session, token }) {
      if (session.user && token?.id) (session.user as any).id = token.id
      return session
    },
  },
})
