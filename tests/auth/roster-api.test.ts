/** @jest-environment node */
import { GET } from '../../src/app/api/roster/route'
import { GET as getProgress } from '../../src/app/api/schools/[schoolId]/progress/route'
import { getSchoolStore } from '../../src/server/storage/runtime'
import { SchoolNotFoundError } from '../../src/server/storage/schools'
import { sampleSchoolRows } from '../fixtures/sampleSchool'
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
  listRosterRows: jest.fn(),
  getSchool: jest.fn(),
  listProgressRows: jest.fn(),
}
const request = (query = '') =>
  GET(new Request(`http://localhost/api/roster${query}`))
beforeEach(() => {
  jest.resetAllMocks()
  jest.mocked(getSchoolStore).mockReturnValue(store as never)
})

it('requires a viewer before storage', async () => {
  mockViewer(null)
  expect((await request()).status).toBe(401)
  expect(getSchoolStore).not.toHaveBeenCalled()
})

it('returns 404 for roster and progress of another school', async () => {
  mockViewer(testViewer({ schools: { 'school-a': 'mentor' } }))
  const school = { id: 'school-b', name: 'Lakeside', currentLessonId: 'week-1' }
  store.listRosterRows.mockImplementation((scope: unknown) => {
    if (scope instanceof Set && !scope.has(school.id))
      throw new SchoolNotFoundError()
    return { schools: [school], students: [], reviews: [] }
  })
  store.getSchool.mockResolvedValue(school)
  store.listProgressRows.mockResolvedValue({ students: [], reviews: [] })
  const responses = await Promise.all([
    request('?school=school-b'),
    getProgress(new Request('http://localhost/api/schools/school-b/progress'), {
      params: Promise.resolve({ schoolId: 'school-b' }),
    }),
  ])
  for (const response of responses) {
    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({ error: 'School not found' })
  }
})

it('rejects malformed school IDs and unknown lessons', async () => {
  mockViewer(testViewer())
  expect((await request('?school=bad+id%21')).status).toBe(400)
  expect((await request('?lesson=week-99')).status).toBe(400)
  expect(getSchoolStore).not.toHaveBeenCalled()
})

it('returns 404 for a well-formed unknown school', async () => {
  mockViewer(testViewer())
  store.listRosterRows.mockRejectedValue(new SchoolNotFoundError())
  expect((await request('?school=nowhere')).status).toBe(404)
  expect(store.listRosterRows).toHaveBeenCalledWith(new Set(['school-maple']), {
    schoolId: 'nowhere',
  })
})

it('filters by school and returns derived roster rows', async () => {
  mockViewer(testViewer())
  store.listRosterRows.mockResolvedValue(sampleSchoolRows)
  const response = await request('?school=school-maple')
  expect(response.status).toBe(200)
  expect(store.listRosterRows).toHaveBeenCalledWith(new Set(['school-maple']), {
    schoolId: 'school-maple',
  })
  const body = await response.json()
  expect(body.schools).toEqual(sampleSchoolRows.schools)
  expect(body.students).toHaveLength(6)
  expect(body.students[0]).toMatchObject({
    id: 'avery',
    schoolName: 'Maple Grove',
    work: 'not_yet_complete',
    understanding: 'developing',
    present: 1,
    total: 3,
  })
})

it('passes an explicit lesson and accepts all schools', async () => {
  mockViewer(testViewer())
  store.listRosterRows.mockResolvedValue(sampleSchoolRows)
  const response = await request('?school=all&lesson=week-1')
  expect(store.listRosterRows).toHaveBeenCalledWith(new Set(['school-maple']), {
    lessonId: 'week-1',
  })
  expect((await response.json()).students[0]).toMatchObject({
    lessonId: 'week-1',
    work: 'not_checked',
  })
})
