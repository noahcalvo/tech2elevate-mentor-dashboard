/** @jest-environment node */
import { GET as listSchools } from '../../src/app/api/schools/route'
import { GET as getProgress } from '../../src/app/api/schools/[schoolId]/progress/route'
import { PUT as putCurrentLesson } from '../../src/app/api/schools/[schoolId]/current-lesson/route'
import { getSchoolStore } from '../../src/server/storage/runtime'
import { SchoolConflictError } from '../../src/server/storage/schools'
import { mockViewer, testViewer } from '../helpers/viewer'

jest.mock('@/auth', () => ({ auth: jest.fn() }))
jest.mock('@/server/auth', () => ({
  ...jest.requireActual('@/server/auth'),
  ...jest.requireActual('../helpers/viewer').viewerMock(),
}))
jest.mock('../../src/server/storage/runtime', () => ({
  getSchoolStore: jest.fn(),
}))

const store = {
  listSchools: jest.fn(),
  getSchool: jest.fn(),
  listProgressRows: jest.fn(),
  setCurrentLesson: jest.fn(),
}
const context = (schoolId = 'school-maple') => ({
  params: Promise.resolve({ schoolId }),
})
const put = (
  body: Record<string, unknown> = {},
  contentType = 'application/json',
) =>
  putCurrentLesson(
    new Request('http://localhost/api/schools/school-maple/current-lesson', {
      method: 'PUT',
      headers: { 'content-type': contentType, 'X-Tgt-User': 'impostor' },
      body: JSON.stringify({
        lessonId: 'week-2',
        expected: 'week-1',
        actor: { id: 'impostor', name: 'Impostor' },
        ...body,
      }),
    }),
    context(),
  )
const progress = (schoolId?: string) =>
  getProgress(
    new Request('http://localhost/api/schools/x/progress'),
    context(schoolId),
  )

beforeEach(() => {
  jest.resetAllMocks()
  jest.mocked(getSchoolStore).mockReturnValue(store as never)
})

it.each([
  'denies every school route without a viewer before reaching storage',
  'denies every school route when the session has expired (requireViewer rejects)',
])('%s', async () => {
  mockViewer(null)
  expect((await listSchools()).status).toBe(401)
  expect((await progress()).status).toBe(401)
  expect((await put()).status).toBe(401)
  expect(getSchoolStore).not.toHaveBeenCalled()
})

it('lists schools and builds class progress for a known school', async () => {
  mockViewer(testViewer())
  const school = {
    id: 'school-maple',
    name: 'Maple Grove',
    currentLessonId: 'week-1',
  }
  store.listSchools.mockResolvedValue([school])
  store.getSchool.mockResolvedValue(school)
  store.listProgressRows.mockResolvedValue({
    students: [{ id: 's1', name: 'Avery Example' }],
    reviews: [],
  })

  expect(await (await listSchools()).json()).toEqual([school])
  expect(await (await progress()).json()).toEqual({
    school,
    students: [
      {
        id: 's1',
        name: 'Avery Example',
        statuses: { 'week-1': 'not_checked' },
      },
    ],
  })
})

it('returns 404 for the progress of an unknown school', async () => {
  mockViewer(testViewer())
  store.getSchool.mockResolvedValue(null)

  const response = await progress('nowhere')

  expect(response.status).toBe(404)
  expect(await response.json()).toEqual({ error: 'School not found' })
})

it("lists only the viewer's schools", async () => {
  mockViewer(testViewer({ schools: { 'school-a': 'mentor' } }))
  const schools = [
    { id: 'school-a', name: 'Maple Grove', currentLessonId: 'week-1' },
    { id: 'school-b', name: 'Lakeside', currentLessonId: 'week-1' },
  ]
  store.listSchools.mockImplementation((scope?: ReadonlySet<string>) =>
    schools.filter(({ id }) => !scope || scope.has(id)),
  )
  expect(await (await listSchools()).json()).toEqual([schools[0]])
})

it('returns 403 for a mentor changing the active week and 200 for an admin', async () => {
  const school = {
    id: 'school-maple',
    name: 'Maple Grove',
    currentLessonId: 'week-2',
  }
  store.setCurrentLesson.mockResolvedValue(school)
  mockViewer(testViewer())
  const denied = await put()
  expect(denied.status).toBe(403)
  expect(await denied.json()).toEqual({ error: 'Not allowed' })
  expect(store.setCurrentLesson).not.toHaveBeenCalled()

  mockViewer(testViewer({ schools: { 'school-maple': 'admin' } }))
  const allowed = await put()
  expect(allowed.status).toBe(200)
  expect(await allowed.json()).toEqual(school)
})

it('returns 404 for an admin changing the active week at another school', async () => {
  mockViewer(testViewer({ schools: { 'school-a': 'admin' } }))
  const response = await put()
  expect(response.status).toBe(404)
  expect(await response.json()).toEqual({ error: 'School not found' })
  expect(getSchoolStore).not.toHaveBeenCalled()
})

it('rejects a browser-simple or malformed week change', async () => {
  mockViewer(testViewer())

  expect((await put({}, 'text/plain')).status).toBe(400)
  expect((await put({ lessonId: 2 })).status).toBe(400)
  expect((await put({ expected: undefined })).status).toBe(400)
  expect(store.setCurrentLesson).not.toHaveBeenCalled()
})

it('changes the week as viewer.actor, ignoring supplied actor and headers', async () => {
  mockViewer(testViewer({ schools: { 'school-maple': 'admin' } }))
  const school = {
    id: 'school-maple',
    name: 'Maple Grove',
    currentLessonId: 'week-2',
  }
  store.setCurrentLesson.mockResolvedValue(school)

  const response = await put()

  expect(store.setCurrentLesson).toHaveBeenCalledWith(
    { id: 'real-user', name: 'Real Mentor' },
    new Set(['school-maple']),
    'school-maple',
    'week-2',
    'week-1',
  )
  expect(await response.json()).toEqual(school)
})

it('returns 409 when the week changed since it was loaded', async () => {
  mockViewer(testViewer({ schools: { 'school-maple': 'admin' } }))
  store.setCurrentLesson.mockRejectedValue(new SchoolConflictError())

  const response = await put()

  expect(response.status).toBe(409)
  expect(await response.json()).toEqual({
    error: 'School changed since it was loaded',
  })
})
