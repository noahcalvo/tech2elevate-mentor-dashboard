/** @jest-environment node */
import { GET } from '@/app/api/schools/[schoolId]/members/route'
import {
  DELETE,
  PATCH,
} from '@/app/api/schools/[schoolId]/members/[userId]/route'
import {
  LastAdminError,
  MemberNotFoundError,
} from '@/server/storage/memberships'
import { getMembershipStore, getSchoolStore } from '@/server/storage/runtime'
import { mockViewer, testViewer } from '../helpers/viewer'

jest.mock('@/auth', () => ({ auth: jest.fn() }))
jest.mock('@/server/auth', () => ({
  ...jest.requireActual('@/server/auth'),
  ...jest.requireActual('../helpers/viewer').viewerMock(),
}))
jest.mock('@/server/storage/runtime', () => ({
  getMembershipStore: jest.fn(),
  getSchoolStore: jest.fn(),
}))

const schoolId = 'school-maple'
const userId = 'member-id'
const context = { params: Promise.resolve({ schoolId, userId }) }
const viewer = testViewer({ schools: { [schoolId]: 'admin' } })
const store = {
  listMembers: jest.fn(),
  changeRole: jest.fn(),
  removeMember: jest.fn(),
}
const schoolExists = jest.fn()
const member = {
  userId,
  githubLogin: 'sample-mentor',
  displayName: null,
  role: 'mentor',
  lastSignInAt: null,
  addedAt: '2026-01-01T00:00:00.000Z',
}
const request = (
  method: string,
  body?: unknown,
  contentType = 'application/json',
) =>
  new Request('http://localhost/api/schools/school-maple/members', {
    method,
    headers: { 'content-type': contentType },
    body: JSON.stringify(body),
  })

beforeEach(() => {
  jest.resetAllMocks()
  mockViewer(viewer)
  jest.mocked(getMembershipStore).mockReturnValue(store)
  jest
    .mocked(getSchoolStore)
    .mockReturnValue({ schoolExists } as ReturnType<typeof getSchoolStore>)
  store.listMembers.mockResolvedValue([member])
  store.changeRole.mockResolvedValue({ ...member, role: 'admin' })
})

afterEach(() => jest.restoreAllMocks())

it('admin manages own school members', async () => {
  expect(await (await GET(request('GET'), context)).json()).toEqual([member])
  const changed = await PATCH(request('PATCH', { role: 'admin' }), context)
  expect(changed.status).toBe(200)
  expect(await changed.json()).toEqual({ ...member, role: 'admin' })
  expect(store.changeRole).toHaveBeenCalledWith(
    viewer.actor,
    schoolId,
    userId,
    'admin',
  )
  expect((await DELETE(request('DELETE'), context)).status).toBe(204)
  expect(store.removeMember).toHaveBeenCalledWith(
    viewer.actor,
    schoolId,
    userId,
  )
})

it.each([
  ['mentor gets 403', testViewer(), 403],
  [
    'admin of another school gets 404',
    testViewer({ schools: { 'school-lake': 'admin' } }),
    404,
  ],
  ['unauthenticated caller gets 401', null, 401],
] as const)('%s', async (_title, deniedViewer, status) => {
  mockViewer(deniedViewer)
  expect((await GET(request('GET'), context)).status).toBe(status)
  expect(
    (await PATCH(request('PATCH', { role: 'admin' }), context)).status,
  ).toBe(status)
  expect((await DELETE(request('DELETE'), context)).status).toBe(status)
  expect(getMembershipStore).not.toHaveBeenCalled()
  expect(getSchoolStore).not.toHaveBeenCalled()
})

it('program owner manages any school, but gets 404 for a missing school', async () => {
  mockViewer(testViewer({ schools: {}, programOwner: true }))
  schoolExists.mockResolvedValue(true)
  expect(await (await GET(request('GET'), context)).json()).toEqual([member])
  expect(
    (await PATCH(request('PATCH', { role: 'admin' }), context)).status,
  ).toBe(200)
  expect((await DELETE(request('DELETE'), context)).status).toBe(204)
  schoolExists.mockResolvedValue(false)
  expect((await GET(request('GET'), context)).status).toBe(404)
})

it('invalid role or content type gives 400', async () => {
  expect(
    (await PATCH(request('PATCH', { role: 'owner' }), context)).status,
  ).toBe(400)
  expect(
    (await PATCH(request('PATCH', { role: 'admin' }, 'text/plain'), context))
      .status,
  ).toBe(400)
  expect(getMembershipStore).not.toHaveBeenCalled()
})

it('preserves the conflict and missing-member messages from the store', async () => {
  store.removeMember.mockRejectedValue(new LastAdminError())
  store.changeRole.mockRejectedValue(new MemberNotFoundError())
  const lastAdmin = await DELETE(request('DELETE'), context)
  const missing = await PATCH(request('PATCH', { role: 'admin' }), context)
  expect(lastAdmin.status).toBe(409)
  expect(await lastAdmin.json()).toEqual({
    error: 'A school needs at least one admin',
  })
  expect(missing.status).toBe(404)
  expect(await missing.json()).toEqual({ error: 'Member not found' })
})
