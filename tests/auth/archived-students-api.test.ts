/** @jest-environment node */
import { POST } from '../../src/app/api/students/[id]/restore/route'
import { GET } from '../../src/app/api/students/archived/route'
import { getStudentStore } from '../../src/server/storage/runtime'
import { SchoolNotFoundError } from '../../src/server/storage/schools'
import {
  StudentConflictError,
  StudentNotFoundError,
} from '../../src/server/storage/students'
import { mockViewer, testViewer } from '../helpers/viewer'

jest.mock('@/auth', () => ({ auth: jest.fn() }))
jest.mock('@/server/auth', () => ({
  ...jest.requireActual('@/server/auth'),
  ...jest.requireActual('../helpers/viewer').viewerMock(),
}))
jest.mock('../../src/server/storage/runtime', () => ({
  getStudentStore: jest.fn(),
}))

const store = { listArchivedStudents: jest.fn(), restoreStudent: jest.fn() }
const list = (query = '') =>
  GET(new Request(`http://localhost/api/students/archived${query}`))
const restore = (contentType = 'application/json') =>
  POST(
    new Request('http://localhost/api/students/student/restore', {
      method: 'POST',
      headers: { 'content-type': contentType, 'X-Tgt-User': 'impostor' },
      body: JSON.stringify({ actor: { id: 'impostor' } }),
    }),
    { params: Promise.resolve({ id: 'student' }) },
  )

beforeEach(() => {
  jest.resetAllMocks()
  jest.mocked(getStudentStore).mockReturnValue(store as never)
})

it('requires a viewer before reaching storage', async () => {
  mockViewer(null)
  expect((await list()).status).toBe(401)
  expect((await restore()).status).toBe(401)
  expect(getStudentStore).not.toHaveBeenCalled()
})

it("lists archived students within the viewer's schools, or one of them", async () => {
  mockViewer(testViewer())
  const scope = new Set(['school-maple'])
  store.listArchivedStudents.mockResolvedValue([{ id: 'student' }])
  for (const query of ['', '?school=all']) {
    const response = await list(query)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual([{ id: 'student' }])
    expect(store.listArchivedStudents).toHaveBeenLastCalledWith(
      scope,
      undefined,
    )
  }
  await list('?school=school-maple')
  expect(store.listArchivedStudents).toHaveBeenLastCalledWith(
    scope,
    'school-maple',
  )
})

it('gives a program owner no access beyond their own memberships', async () => {
  mockViewer(testViewer({ programOwner: true, schools: {} }))
  store.listArchivedStudents.mockResolvedValue([])
  store.restoreStudent.mockRejectedValue(new StudentNotFoundError())
  await list()
  expect(store.listArchivedStudents).toHaveBeenCalledWith(new Set(), undefined)
  expect((await restore()).status).toBe(404)
  expect(store.restoreStudent).toHaveBeenCalledWith(
    expect.anything(),
    new Set(),
    'student',
  )
})

it("returns 404 for another school's archived list and student", async () => {
  mockViewer(testViewer())
  store.listArchivedStudents.mockRejectedValue(new SchoolNotFoundError())
  store.restoreStudent.mockRejectedValue(new StudentNotFoundError())
  expect((await list('?school=school-lake')).status).toBe(404)
  expect((await restore()).status).toBe(404)
})

it('rejects a malformed school ID', async () => {
  mockViewer(testViewer())
  expect((await list('?school=bad+id%21')).status).toBe(400)
  expect(getStudentStore).not.toHaveBeenCalled()
})

it('restores as the signed-in viewer, ignoring supplied actor and headers', async () => {
  mockViewer(testViewer())
  store.restoreStudent.mockResolvedValue({ id: 'student', archived: false })
  const response = await restore()
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ id: 'student', archived: false })
  expect(store.restoreStudent).toHaveBeenCalledWith(
    { id: 'real-user', name: 'Real Mentor' },
    new Set(['school-maple']),
    'student',
  )
})

it('returns 409 when the student was already restored', async () => {
  mockViewer(testViewer())
  store.restoreStudent.mockRejectedValue(new StudentConflictError())
  expect((await restore()).status).toBe(409)
})

it('rejects browser-simple restore requests', async () => {
  mockViewer(testViewer())
  expect((await restore('text/plain')).status).toBe(400)
  expect(getStudentStore).not.toHaveBeenCalled()
})
