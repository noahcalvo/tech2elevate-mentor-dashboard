import { requireViewer, viewerScope } from '@/server/auth'
import { respond } from '@/server/http'
import { getSchoolStore } from '@/server/storage/runtime'

export async function GET() {
  return respond(async () => {
    const viewer = await requireViewer()
    return Response.json(
      await getSchoolStore().listSchools(viewerScope(viewer)),
    )
  })
}
