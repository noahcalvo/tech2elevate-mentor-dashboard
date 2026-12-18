import { requireViewer, viewerScope } from '@/server/auth'
import { requireJson, respond, studentInput } from '@/server/http'
import { getStudentStore } from '@/server/storage/runtime'

export async function GET() {
  return respond(async () => {
    const viewer = await requireViewer()
    return Response.json(
      await getStudentStore().listStudents(viewerScope(viewer)),
    )
  })
}

export async function POST(request: Request) {
  return respond(async () => {
    const viewer = await requireViewer()
    requireJson(request)
    const input = studentInput(await request.json())
    const student = await getStudentStore().createStudent(
      viewer.actor,
      viewerScope(viewer),
      input,
    )
    return Response.json(student, { status: 201 })
  })
}
