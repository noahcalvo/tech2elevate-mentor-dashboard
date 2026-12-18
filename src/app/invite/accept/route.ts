import { auth } from '@/auth'
import { respond } from '@/server/http'
import { clearInviteCookie, readInviteCookie } from '@/server/invites/cookie'
import { InviteNotValidError } from '@/server/storage/invites'
import { getInviteStore } from '@/server/storage/runtime'

function redirectTo(location: string) {
  return new Response(null, {
    status: 307,
    headers: { location, 'cache-control': 'no-store' },
  })
}

// Next.js would otherwise dispatch HEAD to the state-changing GET handler.
export function HEAD() {
  return new Response(null, {
    status: 204,
    headers: { 'cache-control': 'no-store' },
  })
}

export async function GET() {
  return respond(async () => {
    try {
      const session = await auth()
      const { githubId, githubLogin, name } = session?.user ?? {}
      if (
        !githubId ||
        !Number.isSafeInteger(githubId) ||
        githubId < 1 ||
        !githubLogin
      ) {
        return redirectTo('/sign-in')
      }

      const token = await readInviteCookie()
      if (!token) return redirectTo('/invite/invalid')

      const { schoolId, alreadyMember } = await getInviteStore().acceptInvite(
        token,
        {
          githubId,
          login: githubLogin,
          name: name ?? null,
        },
      )
      const query = new URLSearchParams({ school: schoolId })
      if (alreadyMember) query.set('invite', 'already-member')
      return redirectTo(`/?${query}`)
    } catch (error) {
      if (error instanceof InviteNotValidError)
        return redirectTo('/invite/invalid')
      throw error
    } finally {
      await clearInviteCookie()
    }
  })
}
