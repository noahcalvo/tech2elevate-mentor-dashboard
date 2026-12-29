import { requireViewer, viewerScope } from '@/server/auth'
import { InvalidInputError, requireJson, respond } from '@/server/http'
import { getStudentStore } from '@/server/storage/runtime'

import type { LessonReview } from '@/server/storage/students'

type Context = { params: Promise<{ id: string; lessonId: string }> }

export async function PUT(request: Request, context: Context) {
  return respond(async () => {
    const viewer = await requireViewer()
    requireJson(request)
    const value: unknown = await request.json()
    if (!value || typeof value !== 'object') throw new InvalidInputError()
    const { deliverables, understanding, nextStep, expected } =
      value as LessonReview & {
        expected?: LessonReview | null
      }
    if (expected === undefined) throw new InvalidInputError()
    const { id, lessonId } = await context.params
    return Response.json(
      await getStudentStore().saveLessonReview(
        viewer.actor,
        viewerScope(viewer),
        id,
        lessonId,
        // A page loaded before Next step existed doesn't send it. Leave the
        // field out so the stored Next step is kept, not cleared.
        'nextStep' in value
          ? { deliverables, understanding, nextStep }
          : { deliverables, understanding },
        expected,
      ),
    )
  })
}
