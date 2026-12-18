import { requireExistingSchoolManager, requireViewer } from '@/server/auth'
import { respond } from '@/server/http'
import { getInviteStore } from '@/server/storage/runtime'

type Context = { params: Promise<{ schoolId: string; inviteId: string }> }

export async function DELETE(_request: Request, { params }: Context) {
  return respond(async () => {
    const viewer = await requireViewer()
    const { schoolId, inviteId } = await params
    await requireExistingSchoolManager(viewer, schoolId)
    await getInviteStore().cancelInvite(viewer.actor, schoolId, inviteId)
    return new Response(null, { status: 204 })
  })
}
