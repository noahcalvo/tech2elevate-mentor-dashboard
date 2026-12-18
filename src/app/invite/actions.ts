'use server'

import { redirect } from 'next/navigation'
import { signIn } from '@/auth'
import { setInviteCookie } from '@/server/invites/cookie'
import { isInviteToken } from '@/server/invites/tokens'
import { getInviteStore } from '@/server/storage/runtime'

export async function continueWithGithub(token: string): Promise<void> {
  // The link may have expired or been used since the form was rendered.
  if (
    !isInviteToken(token) ||
    !(await getInviteStore().findValidInvite(token))
  ) {
    redirect('/invite/invalid')
  }
  await setInviteCookie(token)
  await signIn('github', { redirectTo: '/invite/accept' })
}
