/** @jest-environment node */
import { GET, PATCH, DELETE } from '../../src/app/api/students/[id]/route'
import { PUT } from '../../src/app/api/students/[id]/reviews/[lessonId]/route'
import { getStudentStore } from '../../src/server/storage/runtime'
import {
  ReviewConflictError,
  StudentConflictError,
  StudentNotFoundError,
} from '../../src/server/storage/students'
import { SchoolNotFoundError } from '../../src/server/storage/schools'
import { mockViewer, testViewer } from '../helpers/viewer'

jest.mock('@/auth', () => ({ auth: jest.fn() }))
jest.mock('@/server/auth', () => ({
  ...jest.requireActual('@/server/auth'),
  ...jest.requireActual('../helpers/viewer').viewerMock(),
}))
jest.mock('../../src/server/storage/runtime', () => ({
  getStudentStore: jest.fn(),
}))

const store = {
  getStudent: jest.fn(),
  listReviews: jest.fn(),
  listAudit: jest.fn(),
  updateStudent: jest.fn(),
  archiveStudent: jest.fn(),
  saveLessonReview: jest.fn(),
}
const context = {
  params: Promise.resolve({ id: 'student', lessonId: 'week-1' }),
}
const makeRequest = (method: string, value: unknown) =>
  new Request('http://localhost/api/students/student', {
    method,
    headers: { 'content-type': 'application/json', 'X-Tgt-User': 'impostor' },
    body: JSON.stringify(value),
  })

beforeEach(() => {
  jest.resetAllMocks()
  jest.mocked(getStudentStore).mockReturnValue(store as never)
})

it("returns 404 for another school's student on GET, PATCH, DELETE and review PUT", async () => {
  mockViewer(testViewer({ schools: { 'school-a': 'mentor' } }))
  const other = {
    id: 'student',
    name: 'Example Student',
    mentorName: 'Mentor',
    schoolId: 'school-b',
  }
  const visible = (scope: unknown) =>
    !(scope instanceof Set) || scope.has(other.schoolId)
  const mutate = (_actor: unknown, scope: unknown) => {
    if (!visible(scope)) throw new StudentNotFoundError()
    return other
  }
  store.getStudent.mockImplementation((scope) =>
    visible(scope) ? other : null,
  )
  store.listReviews.mockResolvedValue([])
  store.listAudit.mockResolvedValue([])
  store.updateStudent.mockImplementation(mutate)
  store.archiveStudent.mockImplementation(mutate)
  store.saveLessonReview.mockImplementation(mutate)
  const responses = await Promise.all([
    GET(makeRequest('POST', {}), context),
    PATCH(
      makeRequest('PATCH', { ...other, schoolId: 'school-a', expected: other }),
      context,
    ),
    DELETE(makeRequest('DELETE', {}), context),
    PUT(
      makeRequest('PUT', {
        understanding: 'confident',
        deliverables: { 'week-1-live-preview': 'present' },
        expected: null,
      }),
      context,
    ),
  ])
  for (const response of responses) {
    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({ error: 'Student not found' })
  }
})

it('refuses to move a student to a school the viewer does not belong to', async () => {
  mockViewer(testViewer({ schools: { 'school-a': 'mentor' } }))
  const before = {
    name: 'Example Student',
    mentorName: 'Mentor',
    schoolId: 'school-a',
  }
  store.updateStudent.mockImplementation((_actor, scope) => {
    if (scope instanceof Set && !scope.has('school-b'))
      throw new SchoolNotFoundError()
    return { ...before, schoolId: 'school-b' }
  })
  const response = await PATCH(
    makeRequest('PATCH', {
      ...before,
      schoolId: 'school-b',
      expected: before,
    }),
    context,
  )
  expect(response.status).toBe(404)
  expect(await response.json()).toEqual({ error: 'School not found' })
})

it('denies every detail operation when the session has expired (requireViewer rejects)', async () => {
  mockViewer(null)
  expect((await GET(makeRequest('POST', {}), context)).status).toBe(401)
  expect((await PATCH(makeRequest('PATCH', {}), context)).status).toBe(401)
  expect((await DELETE(makeRequest('POST', {}), context)).status).toBe(401)
  expect((await PUT(makeRequest('PUT', {}), context)).status).toBe(401)
  expect(getStudentStore).not.toHaveBeenCalled()
})

it('returns detail and uses viewer.actor for edits, archive and reviews, ignoring supplied actor and headers', async () => {
  mockViewer(
    testViewer({
      schools: { 'school-maple': 'mentor', 'school-lake': 'mentor' },
    }),
  )
  store.getStudent.mockResolvedValue({ id: 'student' })
  store.listReviews.mockResolvedValue([])
  store.listAudit.mockResolvedValue([])
  expect(await (await GET(makeRequest('POST', {}), context)).json()).toEqual({
    student: { id: 'student' },
    reviews: [],
    audit: [],
  })
  store.updateStudent.mockResolvedValue({ id: 'student' })
  store.archiveStudent.mockResolvedValue({ id: 'student' })
  store.saveLessonReview.mockResolvedValue({
    understanding: 'confident',
    deliverables: { 'week-1-live-preview': 'present' },
  })
  const actor = { id: 'real-user', name: 'Real Mentor' }
  const scope = new Set(['school-maple', 'school-lake'])
  expect(
    (
      await PATCH(
        makeRequest('PATCH', {
          name: 'Updated',
          mentorName: 'Mentor',
          schoolId: 'school-lake',
          expected: {
            name: 'Before',
            mentorName: 'Mentor A',
            schoolId: 'school-maple',
          },
          actor: { id: 'impostor' },
        }),
        context,
      )
    ).status,
  ).toBe(200)
  expect(store.updateStudent).toHaveBeenCalledWith(
    actor,
    scope,
    'student',
    { name: 'Updated', mentorName: 'Mentor', schoolId: 'school-lake' },
    { name: 'Before', mentorName: 'Mentor A', schoolId: 'school-maple' },
  )
  expect((await DELETE(makeRequest('POST', {}), context)).status).toBe(200)
  expect(store.archiveStudent).toHaveBeenCalledWith(actor, scope, 'student')
  const review = {
    understanding: 'confident',
    deliverables: { 'week-1-live-preview': 'present' },
  }
  expect(
    (
      await PUT(
        makeRequest('PUT', {
          ...review,
          expected: null,
          actor: { id: 'impostor' },
        }),
        context,
      )
    ).status,
  ).toBe(200)
  expect(store.saveLessonReview).toHaveBeenCalledWith(
    actor,
    scope,
    'student',
    'week-1',
    review,
    null,
  )
})

it('returns a conflict when the review changed after it was loaded', async () => {
  mockViewer(testViewer())
  store.saveLessonReview.mockRejectedValue(
    new ReviewConflictError('Review changed'),
  )
  const review = {
    understanding: 'confident',
    deliverables: { 'week-1-live-preview': 'present' },
    expected: null,
  }
  expect((await PUT(makeRequest('PUT', review), context)).status).toBe(409)
})

it('forwards a sent next step and returns the saved one, but never invents one for older pages', async () => {
  mockViewer(testViewer())
  const work = {
    understanding: 'confident',
    deliverables: { 'week-1-live-preview': 'present' },
  }
  store.saveLessonReview.mockResolvedValue({
    ...work,
    nextStep: 'Add a footer.',
  })
  for (const nextStep of ['  Add a footer. ', null, '']) {
    const response = await PUT(
      makeRequest('PUT', {
        ...work,
        nextStep,
        expected: { ...work, nextStep: null },
      }),
      context,
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      ...work,
      nextStep: 'Add a footer.',
    })
    expect(store.saveLessonReview).toHaveBeenLastCalledWith(
      { id: 'real-user', name: 'Real Mentor' },
      new Set(['school-maple']),
      'student',
      'week-1',
      { ...work, nextStep },
      { ...work, nextStep: null },
    )
  }
  await PUT(makeRequest('PUT', { ...work, expected: work }), context)
  expect(store.saveLessonReview.mock.lastCall?.[4]).not.toHaveProperty(
    'nextStep',
  )
})

it('requires a review baseline before saving', async () => {
  mockViewer(testViewer())
  const review = {
    understanding: 'confident',
    deliverables: { 'week-1-live-preview': 'present' },
  }
  expect((await PUT(makeRequest('PUT', review), context)).status).toBe(400)
  expect(store.saveLessonReview).not.toHaveBeenCalled()
})

it('requires valid student baseline details before updating', async () => {
  mockViewer(testViewer())
  for (const expected of [
    undefined,
    null,
    {},
    { name: 'Before' },
    { name: 'Before', mentorName: 'Mentor' },
  ]) {
    const request = makeRequest('PATCH', {
      name: 'Updated',
      mentorName: 'Mentor',
      schoolId: 'school-maple',
      expected,
    })
    expect((await PATCH(request, context)).status).toBe(400)
  }
  expect(store.updateStudent).not.toHaveBeenCalled()
})

it('returns a conflict when student details changed after loading', async () => {
  mockViewer(testViewer())
  store.updateStudent.mockRejectedValue(
    new StudentConflictError('Student changed'),
  )
  const request = makeRequest('PATCH', {
    name: 'Updated',
    mentorName: 'Mentor',
    schoolId: 'school-maple',
    expected: {
      name: 'Before',
      mentorName: 'Mentor',
      schoolId: 'school-maple',
    },
  })
  expect((await PATCH(request, context)).status).toBe(409)
})

it('preserves the exact stored baseline when checking an update', async () => {
  mockViewer(testViewer())
  store.updateStudent.mockResolvedValue({ id: 'student' })
  const expected = {
    name: ' Student ',
    mentorName: ' Mentor ',
    schoolId: 'school-maple',
  }
  const request = makeRequest('PATCH', {
    name: 'Updated',
    mentorName: 'Mentor',
    schoolId: 'school-maple',
    expected,
  })
  expect((await PATCH(request, context)).status).toBe(200)
  expect(store.updateStudent).toHaveBeenCalledWith(
    { id: 'real-user', name: 'Real Mentor' },
    new Set(['school-maple']),
    'student',
    { name: 'Updated', mentorName: 'Mentor', schoolId: 'school-maple' },
    expected,
  )
})

it('rejects browser-simple writes to detail routes', async () => {
  mockViewer(testViewer())
  const simple = () =>
    new Request('http://localhost/api/students/student', {
      method: 'POST',
      headers: { 'content-type': 'text/plain' },
      body: '{}',
    })
  expect((await PATCH(simple(), context)).status).toBe(400)
  expect((await DELETE(simple(), context)).status).toBe(400)
  expect((await PUT(simple(), context)).status).toBe(400)
  expect(getStudentStore).not.toHaveBeenCalled()
})
