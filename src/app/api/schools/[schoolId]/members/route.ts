import { requireExistingSchoolManager, requireViewer } from '@/server/auth'
import { respond } from '@/server/http'
import { getMembershipStore } from '@/server/storage/runtime'

type Context = { params: Promise<{ schoolId: string }> }

export async function GET(_request: Request, context: Context) {
  return respond(async () => {
    const viewer = await requireViewer()
    const { schoolId } = await context.params
    await requireExistingSchoolManager(viewer, schoolId)
    return Response.json(await getMembershipStore().listMembers(schoolId))
  })
}
