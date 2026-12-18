import { requireSchoolRole, requireViewer, viewerScope } from '@/server/auth'
import { InvalidInputError, requireJson, respond } from '@/server/http'
import { getSchoolStore } from '@/server/storage/runtime'

type Context = { params: Promise<{ schoolId: string }> }

export async function PUT(request: Request, context: Context) {
  return respond(async () => {
    const viewer = await requireViewer()
    requireJson(request)
    const body: unknown = await request.json()
    const { lessonId, expected } = (body ?? {}) as Record<string, unknown>
    if (typeof lessonId !== 'string' || typeof expected !== 'string') {
      throw new InvalidInputError()
    }
    const { schoolId } = await context.params
    requireSchoolRole(viewer, schoolId, 'admin')
    return Response.json(
      await getSchoolStore().setCurrentLesson(
        viewer.actor,
        viewerScope(viewer),
        schoolId,
        lessonId,
        expected,
      ),
    )
  })
}
