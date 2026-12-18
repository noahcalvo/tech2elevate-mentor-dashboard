import { requireViewer, viewerScope } from '@/server/auth'
import { requireJson, respond, studentInput } from '@/server/http'
import { getStudentStore } from '@/server/storage/runtime'
import { StudentNotFoundError } from '@/server/storage/students'

type Context = { params: Promise<{ id: string }> }

export async function GET(_request: Request, context: Context) {
  return respond(async () => {
    const scope = viewerScope(await requireViewer())
    const { id } = await context.params
    const store = getStudentStore()
    const student = await store.getStudent(scope, id)
    if (!student) throw new StudentNotFoundError()
    const [reviews, audit] = await Promise.all([
      store.listReviews(scope, id),
      store.listAudit(scope, id),
    ])
    if (!reviews || !audit) throw new StudentNotFoundError()
    return Response.json({ student, reviews, audit })
  })
}

export async function PATCH(request: Request, context: Context) {
  return respond(async () => {
    const viewer = await requireViewer()
    requireJson(request)
    const body = await request.json()
    const input = studentInput(body)
    const expected = studentInput(body.expected, false)
    const { id } = await context.params
    return Response.json(
      await getStudentStore().updateStudent(
        viewer.actor,
        viewerScope(viewer),
        id,
        input,
        expected,
      ),
    )
  })
}

export async function DELETE(request: Request, context: Context) {
  return respond(async () => {
    const viewer = await requireViewer()
    requireJson(request)
    const { id } = await context.params
    return Response.json(
      await getStudentStore().archiveStudent(
        viewer.actor,
        viewerScope(viewer),
        id,
      ),
    )
  })
}
