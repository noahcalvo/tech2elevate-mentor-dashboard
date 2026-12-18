import { buildSchoolProgress } from '@/features/schools/progress'
import { requireSchoolRole, requireViewer, viewerScope } from '@/server/auth'
import { respond } from '@/server/http'
import { getSchoolStore } from '@/server/storage/runtime'
import { SchoolNotFoundError } from '@/server/storage/schools'

type Context = { params: Promise<{ schoolId: string }> }

export async function GET(_request: Request, context: Context) {
  return respond(async () => {
    const viewer = await requireViewer()
    const { schoolId } = await context.params
    requireSchoolRole(viewer, schoolId, 'mentor')
    const scope = viewerScope(viewer)
    const store = getSchoolStore()
    const school = await store.getSchool(scope, schoolId)
    if (!school) throw new SchoolNotFoundError()
    const { students, reviews } = await store.listProgressRows(scope, schoolId)
    return Response.json({
      school,
      students: buildSchoolProgress(school.currentLessonId, students, reviews),
    })
  })
}
