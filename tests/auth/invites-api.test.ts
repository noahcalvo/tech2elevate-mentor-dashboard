/** @jest-environment node */
import { GET, POST } from '@/app/api/schools/[schoolId]/invites/route'
import { DELETE } from '@/app/api/schools/[schoolId]/invites/[inviteId]/route'
import { InviteNotFoundError } from '@/server/storage/invites'
import { getInviteStore, getSchoolStore } from '@/server/storage/runtime'
import { mockViewer, testViewer } from '../helpers/viewer'

jest.mock('@/auth', () => ({ auth: jest.fn() }))
jest.mock('@/server/auth', () => ({
  ...jest.requireActual('@/server/auth'),
  ...jest.requireActual('../helpers/viewer').viewerMock(),
}))
jest.mock('@/server/storage/runtime', () => ({
  getInviteStore: jest.fn(),
  getSchoolStore: jest.fn(),
}))

const schoolId = 'school-maple'
const inviteId = 'invite-one'
const token = 'x'.repeat(43)
const context = { params: Promise.resolve({ schoolId, inviteId }) }
const viewer = testViewer({ schools: { [schoolId]: 'admin' } })
const invite = {
  id: inviteId,
  schoolId,
  role: 'mentor',
  createdById: viewer.actor.id,
  createdByName: viewer.actor.name,
  createdAt: '2026-01-01T00:00:00.000Z',
  expiresAt: '2026-01-08T00:00:00.000Z',
}
const store = {
  listPendingInvites: jest.fn(),
  createInvite: jest.fn(),
  cancelInvite: jest.fn(),
}
const schoolExists = jest.fn()
const request = (method: string, body?: unknown) =>
  new Request('https://request.example/api/schools/school-maple/invites', {
    method,
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
  })
const post = (body: unknown = { role: 'mentor' }) =>
  POST(request('POST', body), context)

beforeEach(() => {
  jest.resetAllMocks()
  jest.replaceProperty(process, 'env', {
    ...process.env,
    AUTH_URL: 'https://canonical.example/api/auth',
  })
  mockViewer(viewer)
  jest
    .mocked(getInviteStore)
    .mockReturnValue(store as unknown as ReturnType<typeof getInviteStore>)
  jest
    .mocked(getSchoolStore)
    .mockReturnValue({ schoolExists } as ReturnType<typeof getSchoolStore>)
  store.createInvite.mockResolvedValue({ invite, token })
  store.listPendingInvites.mockResolvedValue([invite])
})

afterEach(() => jest.restoreAllMocks())

it('admin creates, lists and cancels invites for own school', async () => {
  const created = await post()
  expect(created.status).toBe(201)
  expect(await created.json()).toEqual({
    invite,
    url: `https://canonical.example/invite/${token}`,
  })
  expect(store.createInvite).toHaveBeenCalledWith(
    viewer.actor,
    schoolId,
    'mentor',
  )
  expect(await (await GET(request('GET'), context)).json()).toEqual([invite])
  expect(store.listPendingInvites).toHaveBeenCalledWith(schoolId)
  expect((await DELETE(request('DELETE'), context)).status).toBe(204)
  expect(store.cancelInvite).toHaveBeenCalledWith(
    viewer.actor,
    schoolId,
    inviteId,
  )
})

it.each([
  ['mentor gets 403', testViewer({ schools: { [schoolId]: 'mentor' } }), 403],
  [
    'admin of another school gets 404',
    testViewer({ schools: { 'school-lake': 'admin' } }),
    404,
  ],
] as const)('%s', async (_title, denied, status) => {
  mockViewer(denied)
  expect((await post()).status).toBe(status)
  expect((await GET(request('GET'), context)).status).toBe(status)
  expect((await DELETE(request('DELETE'), context)).status).toBe(status)
  expect(getInviteStore).not.toHaveBeenCalled()
})

it('program owner can invite to any school', async () => {
  const owner = testViewer({ programOwner: true, schools: {} })
  mockViewer(owner)
  schoolExists.mockResolvedValue(true)
  delete process.env.AUTH_URL
  const created = await post()
  expect(created.status).toBe(201)
  expect(await created.json()).toMatchObject({
    url: `https://request.example/invite/${token}`,
  })
  expect(store.createInvite).toHaveBeenCalledWith(
    owner.actor,
    schoolId,
    'mentor',
  )
  schoolExists.mockResolvedValue(false)
  expect((await post()).status).toBe(404)
})

it('invalid role gives 400', async () => {
  expect((await post({ role: 'owner' })).status).toBe(400)
  expect(getInviteStore).not.toHaveBeenCalled()
})

it('rejects invite creation bodies over 1 KB', async () => {
  expect(
    (await post({ role: 'mentor', padding: 'x'.repeat(1024) })).status,
  ).toBe(413)
  expect(getInviteStore).not.toHaveBeenCalled()
})

it('returns a neutral 404 for an invite that cannot be cancelled', async () => {
  store.cancelInvite.mockRejectedValue(new InviteNotFoundError())
  const response = await DELETE(request('DELETE'), context)
  expect(response.status).toBe(404)
  expect(await response.json()).toEqual({ error: 'Invite not found' })
})
