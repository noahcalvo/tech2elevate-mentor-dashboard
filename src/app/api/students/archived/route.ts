import { requireViewer, viewerScope } from '@/server/auth'
import { InvalidInputError, isSchoolIdFormat, respond } from '@/server/http'
import { getStudentStore } from '@/server/storage/runtime'

export async function GET(request: Request) {
  return respond(async () => {
    const viewer = await requireViewer()
    const school = new URL(request.url).searchParams.get('school')
    if (school !== null && school !== 'all' && !isSchoolIdFormat(school)) {
      throw new InvalidInputError()
    }
    return Response.json(
      await getStudentStore().listArchivedStudents(
        viewerScope(viewer),
        isSchoolIdFormat(school) ? school : undefined,
      ),
    )
  })
}
