/** @jest-environment node */
import { ForbiddenError, requireViewer } from '@/server/auth'

import { GET, POST } from '../../src/app/api/students/route'
import { GET as listSchools } from '../../src/app/api/schools/route'
import { GET as getRoster } from '../../src/app/api/roster/route'
import {
  getSchoolStore,
  getStudentStore,
} from '../../src/server/storage/runtime'
import { SchoolNotFoundError } from '../../src/server/storage/schools'
import { mockViewer, testViewer } from '../helpers/viewer'

jest.mock('@/auth', () => ({ auth: jest.fn() }))
jest.mock('@/server/auth', () => ({
  ...jest.requireActual('@/server/auth'),
  ...jest.requireActual('../helpers/viewer').viewerMock(),
}))
jest.mock('../../src/server/storage/runtime', () => ({
  getSchoolStore: jest.fn(),
  getStudentStore: jest.fn(),
}))

const store = { listStudents: jest.fn(), createStudent: jest.fn() }
const request = (body: Record<string, unknown> = {}) =>
  new Request('http://localhost/api/students', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-Tgt-User': 'impostor' },
    body: JSON.stringify({
      name: 'Test Student',
      mentorName: 'Test Mentor',
      schoolId: 'school-maple',
      actor: { id: 'impostor', name: 'Impostor' },
      ...body,
    }),
  })

beforeEach(() => {
  jest.resetAllMocks()
  jest.mocked(getStudentStore).mockReturnValue(store as never)
})

it('program owner with no memberships sees no schools and no students', async () => {
  mockViewer(testViewer({ programOwner: true, schools: {} }))
  const school = {
    id: 'school-a',
    name: 'Maple Grove',
    currentLessonId: 'week-1',
  }
  const student = {
    id: 'student',
    name: 'Example Student',
    mentorName: 'Mentor',
    schoolId: school.id,
  }
  const schoolsInScope = (scope?: ReadonlySet<string>) =>
    !scope || scope.has(school.id) ? [school] : []
  const studentsInScope = (scope?: ReadonlySet<string>) =>
    !scope || scope.has(school.id) ? [student] : []
  jest.mocked(getSchoolStore).mockReturnValue({
    listSchools: schoolsInScope,
    listRosterRows: (scope: unknown) => ({
      schools: schoolsInScope(scope instanceof Set ? scope : undefined),
      students: studentsInScope(scope instanceof Set ? scope : undefined),
      reviews: [],
    }),
  } as never)
  store.listStudents.mockImplementation(studentsInScope)

  const schools = await listSchools()
  const students = await GET()
  const roster = await getRoster(
    new Request('http://localhost/api/roster?school=all'),
  )
  expect([schools.status, students.status, roster.status]).toEqual([
    200, 200, 200,
  ])
  expect(await schools.json()).toEqual([])
  expect(await students.json()).toEqual([])
  expect(await roster.json()).toEqual({ schools: [], students: [] })
})

it.each([
  'denies list and write access without a viewer before reaching storage',
  'denies list and write access when the session has expired (requireViewer rejects)',
])('%s', async () => {
  mockViewer(null)
  expect((await GET()).status).toBe(401)
  expect((await POST(request())).status).toBe(401)
  expect(getStudentStore).not.toHaveBeenCalled()
})

it('answers 403 for a forbidden operation without disclosing error details', async () => {
  jest
    .mocked(requireViewer)
    .mockRejectedValue(new ForbiddenError('private reason'))

  const response = await GET()
  expect(response.status).toBe(403)
  expect(await response.json()).toEqual({ error: 'Not allowed' })
})

it('uses viewer.actor, ignoring supplied actor and headers', async () => {
  mockViewer(testViewer())
  store.createStudent.mockResolvedValue({ id: 'student' })
  expect((await POST(request())).status).toBe(201)
  expect(store.createStudent).toHaveBeenCalledWith(
    { id: 'real-user', name: 'Real Mentor' },
    new Set(['school-maple']),
    {
      name: 'Test Student',
      mentorName: 'Test Mentor',
      schoolId: 'school-maple',
    },
  )
  store.listStudents.mockResolvedValue([{ id: 'student' }])
  expect(await (await GET()).json()).toEqual([{ id: 'student' }])
})

it('rejects a student without a school ID before reaching storage', async () => {
  mockViewer(testViewer())
  for (const schoolId of [undefined, '']) {
    expect((await POST(request({ schoolId }))).status).toBe(400)
  }
  expect(getStudentStore).not.toHaveBeenCalled()
})

it('rejects a malformed school id with 400', async () => {
  mockViewer(testViewer())
  expect((await POST(request({ schoolId: 'bad id!' }))).status).toBe(400)
  expect((await POST(request({ schoolId: 'all' }))).status).toBe(400)
})

it('returns 404 for a well-formed unknown school', async () => {
  mockViewer(testViewer())
  store.createStudent.mockRejectedValue(
    new SchoolNotFoundError('School not found'),
  )
  expect((await POST(request({ schoolId: 'unknown-school' }))).status).toBe(404)
})

it('rejects browser-simple mutation requests that could bypass CORS preflight', async () => {
  mockViewer(testViewer())
  const crossSite = new Request('http://localhost/api/students', {
    method: 'POST',
    headers: { 'content-type': 'text/plain' },
    body: JSON.stringify({ name: 'Student', mentorName: 'Mentor' }),
  })
  expect((await POST(crossSite)).status).toBe(400)
  expect(getStudentStore).not.toHaveBeenCalled()
})
