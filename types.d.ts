import type { DefaultSession } from 'next-auth'

declare module 'next-auth' {
  interface Session {
    user: DefaultSession['user'] & { githubId: number; githubLogin?: string }
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    githubId?: number
    githubLogin?: string
  }
}
