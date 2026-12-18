import {
  isSchoolRole,
  requireExistingSchoolManager,
  requireViewer,
} from '@/server/auth'
import { InvalidInputError, requireJson, respond } from '@/server/http'
import { getMembershipStore } from '@/server/storage/runtime'

type Context = { params: Promise<{ schoolId: string; userId: string }> }

export async function PATCH(request: Request, context: Context) {
  return respond(async () => {
    const viewer = await requireViewer()
    const { schoolId, userId } = await context.params
    await requireExistingSchoolManager(viewer, schoolId)
    requireJson(request)
    const body: unknown = await request.json()
    const { role } = (body ?? {}) as Record<string, unknown>
    if (!isSchoolRole(role)) throw new InvalidInputError()

    return Response.json(
      await getMembershipStore().changeRole(
        viewer.actor,
        schoolId,
        userId,
        role,
      ),
    )
  })
}

export async function DELETE(_request: Request, context: Context) {
  return respond(async () => {
    const viewer = await requireViewer()
    const { schoolId, userId } = await context.params
    await requireExistingSchoolManager(viewer, schoolId)
    await getMembershipStore().removeMember(viewer.actor, schoolId, userId)
    return new Response(null, { status: 204 })
  })
}
