import { requireProgramOwner, requireViewer } from '@/server/auth'
import {
  InvalidInputError,
  inviteLinkBase,
  requireJson,
  respond,
} from '@/server/http'
import { getSchoolStore } from '@/server/storage/runtime'

export async function GET() {
  return respond(async () => {
    const viewer = await requireViewer()
    requireProgramOwner(viewer)
    return Response.json(await getSchoolStore().listSchoolSummaries())
  })
}

export async function POST(request: Request) {
  return respond(async () => {
    const viewer = await requireViewer()
    requireProgramOwner(viewer)
    requireJson(request)
    const body: unknown = await request.json()
    const { name } = (body ?? {}) as Record<string, unknown>
    const trimmedName = typeof name === 'string' ? name.trim() : ''
    if (!trimmedName || trimmedName.length > 120) {
      throw new InvalidInputError()
    }

    const base = inviteLinkBase(request)
    const {
      school,
      adminInvite: { invite, token },
    } = await getSchoolStore().createSchool(viewer.actor, trimmedName)
    return Response.json(
      { school, adminInvite: { invite, url: new URL(token, base).href } },
      { status: 201, headers: { 'cache-control': 'no-store' } },
    )
  })
}
