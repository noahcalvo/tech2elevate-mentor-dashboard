/** @jest-environment node */
import { GET, POST } from '@/app/api/program/schools/route'
import { getSchoolStore } from '@/server/storage/runtime'
import { SchoolNameConflictError } from '@/server/storage/schools'
import { mockViewer, testViewer } from '../helpers/viewer'

jest.mock('@/auth', () => ({ auth: jest.fn() }))
jest.mock('@/server/auth', () => ({
  ...jest.requireActual('@/server/auth'),
  ...jest.requireActual('../helpers/viewer').viewerMock(),
}))
jest.mock('@/server/storage/runtime', () => ({ getSchoolStore: jest.fn() }))

const store = { listSchoolSummaries: jest.fn(), createSchool: jest.fn() }
const owner = testViewer({ programOwner: true, schools: {} })
const school = {
  id: 'school-pine',
  name: 'Pine Ridge',
  currentLessonId: 'week-1',
}
const invite = {
  id: 'invite-initial-admin',
  schoolId: school.id,
  role: 'admin',
  createdById: owner.actor.id,
  createdByName: owner.actor.name,
  createdAt: '2026-01-01T00:00:00.000Z',
  expiresAt: '2026-01-08T00:00:00.000Z',
}
const token = 'x'.repeat(43)
const post = (
  body: unknown = { name: '  Pine Ridge  ' },
  contentType = 'application/json',
) =>
  POST(
    new Request('http://localhost/api/program/schools', {
      method: 'POST',
      headers: { 'content-type': contentType },
      body: JSON.stringify(body),
    }),
  )

beforeEach(() => {
  jest.resetAllMocks()
  jest.replaceProperty(process, 'env', {
    ...process.env,
    AUTH_URL: 'https://school.example',
  })
  mockViewer(owner)
  jest
    .mocked(getSchoolStore)
    .mockReturnValue(store as unknown as ReturnType<typeof getSchoolStore>)
})

afterEach(() => jest.restoreAllMocks())

it('non-owner gets 403', async () => {
  mockViewer(testViewer({ schools: { 'school-pine': 'admin' } }))
  expect((await GET()).status).toBe(403)
  expect((await post()).status).toBe(403)
  expect(getSchoolStore).not.toHaveBeenCalled()
})

it('creates a school with no admin and returns an admin invite link', async () => {
  store.createSchool.mockResolvedValue({
    school,
    adminInvite: { invite, token },
  })
  const summaries = [
    { id: 'school-pine', name: 'Pine Ridge', adminCount: 0, studentCount: 0 },
  ]
  store.listSchoolSummaries.mockResolvedValue(summaries)
  const created = await post()
  expect(created.status).toBe(201)
  expect(await created.json()).toEqual({
    school,
    adminInvite: { invite, url: `https://school.example/invite/${token}` },
  })
  expect(store.createSchool).toHaveBeenCalledWith(owner.actor, 'Pine Ridge')
  expect(await (await GET()).json()).toEqual(summaries)
})

it('duplicate name gives 409', async () => {
  store.createSchool.mockRejectedValue(new SchoolNameConflictError())
  const response = await post()
  expect(response.status).toBe(409)
  expect(await response.json()).toEqual({
    error: 'A school with this name already exists',
  })
})

it('rejects invalid school creation input', async () => {
  expect((await post({ name: ' ' })).status).toBe(400)
  expect((await post({ name: 'a'.repeat(121) })).status).toBe(400)
  expect((await post(undefined, 'text/plain')).status).toBe(400)
  expect(store.createSchool).not.toHaveBeenCalled()
})
