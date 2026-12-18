import { weekNumber } from '@/features/curriculum/lessons'
import { buildRoster } from '@/features/students/roster'
import { requireViewer, viewerScope } from '@/server/auth'
import { InvalidInputError, isSchoolIdFormat, respond } from '@/server/http'
import { getSchoolStore } from '@/server/storage/runtime'

export async function GET(request: Request) {
  return respond(async () => {
    const viewer = await requireViewer()
    const params = new URL(request.url).searchParams
    const school = params.get('school')
    const lesson = params.get('lesson')
    if (school !== null && school !== 'all' && !isSchoolIdFormat(school)) {
      throw new InvalidInputError()
    }
    if (lesson !== null && weekNumber(lesson) === undefined) {
      throw new InvalidInputError()
    }
    const options = {
      ...(isSchoolIdFormat(school) ? { schoolId: school } : {}),
      ...(lesson !== null ? { lessonId: lesson } : {}),
    }
    const rows = await getSchoolStore().listRosterRows(
      viewerScope(viewer),
      options,
    )
    return Response.json({
      schools: rows.schools,
      students: buildRoster(rows, lesson ?? undefined),
    })
  })
}
