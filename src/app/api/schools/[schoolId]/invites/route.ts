import {
  isSchoolRole,
  requireExistingSchoolManager,
  requireViewer,
} from '@/server/auth'
import {
  InvalidInputError,
  inviteLinkBase,
  readBodyWithLimit,
  requireJson,
  respond,
} from '@/server/http'
import { getInviteStore } from '@/server/storage/runtime'

type Context = { params: Promise<{ schoolId: string }> }

export async function GET(_request: Request, { params }: Context) {
  return respond(async () => {
    const viewer = await requireViewer()
    const { schoolId } = await params
    await requireExistingSchoolManager(viewer, schoolId)
    return Response.json(await getInviteStore().listPendingInvites(schoolId))
  })
}

export async function POST(request: Request, { params }: Context) {
  return respond(async () => {
    const viewer = await requireViewer()
    const { schoolId } = await params
    await requireExistingSchoolManager(viewer, schoolId)
    requireJson(request)
    const body = await readBodyWithLimit(request, 1024)
    const { role } = (JSON.parse(new TextDecoder().decode(body)) ??
      {}) as Record<string, unknown>
    if (!isSchoolRole(role)) throw new InvalidInputError()

    const base = inviteLinkBase(request)
    const { invite, token } = await getInviteStore().createInvite(
      viewer.actor,
      schoolId,
      role,
    )
    return Response.json(
      { invite, url: new URL(token, base).href },
      { status: 201, headers: { 'cache-control': 'no-store' } },
    )
  })
}
