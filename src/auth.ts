import NextAuth from 'next-auth'
import GitHub from 'next-auth/providers/github'

import { readInviteCookie } from '@/server/invites/cookie'
import { isProgramOwner } from '@/server/programOwners'
import { getInviteStore, getUserStore } from '@/server/storage/runtime'

import type { NextAuthConfig } from 'next-auth'

export const authCallbacks = {
  async signIn({ account, profile }) {
    if (account?.provider !== 'github' || typeof profile?.login !== 'string') {
      return false
    }
    const githubId = Number(profile.id)
    if (!Number.isSafeInteger(githubId) || githubId <= 0) return false

    const programOwner = isProgramOwner(githubId)
    const inviteToken = programOwner ? null : await readInviteCookie()
    const validInvite = !!(
      inviteToken && (await getInviteStore().findValidInvite(inviteToken))
    )
    const store = getUserStore()
    const user = await store.recordSignIn(
      { githubId, login: profile.login, name: profile.name ?? null },
      { createIfMissing: programOwner || validInvite },
    )
    if (programOwner || validInvite) return true
    if (!user) return false

    const access = await store.findAccess(githubId)
    return !!access?.memberships.length
  },

  jwt({ token, profile }) {
    if (profile) {
      token.githubId = Number(profile.id)
      if (typeof profile.login === 'string') token.githubLogin = profile.login
    }
    return token
  },

  session({ session, token }) {
    if (typeof token.githubId === 'number')
      session.user.githubId = token.githubId
    if (typeof token.githubLogin === 'string')
      session.user.githubLogin = token.githubLogin
    return session
  },

  authorized({ auth }) {
    return !!auth?.user
  },
} satisfies NonNullable<NextAuthConfig['callbacks']>

export const { auth, handlers, signIn, signOut } = NextAuth({
  providers: [GitHub], // Auth.js infers AUTH_GITHUB_ID and AUTH_GITHUB_SECRET.
  session: { strategy: 'jwt', maxAge: 43200 },
  pages: { signIn: '/sign-in', error: '/sign-in' },
  callbacks: authCallbacks,
})
