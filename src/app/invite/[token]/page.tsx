import { connection } from 'next/server'
import { InvitePage } from '@/features/invites/InvitePage'
import { getInviteStore } from '@/server/storage/runtime'
import { continueWithGithub } from '../actions'

export default async function InviteTokenPage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  await connection()
  const { token } = await params
  const invite = await getInviteStore().findValidInvite(token)
  return (
    <InvitePage
      invitation={
        invite && {
          schoolName: invite.schoolName,
          role: invite.role,
          action: continueWithGithub.bind(null, token),
        }
      }
    />
  )
}
