import { requireViewer, viewerScope } from '@/server/auth'
import { requireJson, respond } from '@/server/http'
import { getStudentStore } from '@/server/storage/runtime'

type Context = { params: Promise<{ id: string }> }

export async function POST(request: Request, context: Context) {
  return respond(async () => {
    const viewer = await requireViewer()
    requireJson(request)
    const { id } = await context.params
    return Response.json(
      await getStudentStore().restoreStudent(
        viewer.actor,
        viewerScope(viewer),
        id,
      ),
    )
  })
}
