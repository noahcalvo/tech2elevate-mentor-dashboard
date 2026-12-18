import { auth } from '@/auth'
import { getViewer, requireViewer, UnauthorizedError } from '@/server/auth'
import { getUserStore } from '@/server/storage/runtime'

jest.mock('@/auth', () => ({ auth: jest.fn() }))
jest.mock('@/server/storage/runtime', () => ({ getUserStore: jest.fn() }))

const findAccess = jest.fn()
const user = {
  id: 'user-row-id',
  githubId: 22,
  githubLogin: 'mentor-example',
  displayName: 'Mentor Example',
}
const memberships = [{ schoolId: 'school-maple', role: 'mentor' }]
const session = { expires: '2100-01-01T00:00:00Z', user: { githubId: 22 } }

beforeEach(() => {
  jest.resetAllMocks()
  jest.replaceProperty(process, 'env', {
    ...process.env,
    PROGRAM_OWNER_GITHUB_IDS: '',
  })
  jest.mocked(auth).mockResolvedValue(session as never)
  jest
    .mocked(getUserStore)
    .mockReturnValue({ findAccess, recordSignIn: jest.fn() })
})

afterEach(() => jest.restoreAllMocks())

it('returns null with no session, no githubId, or no user row', async () => {
  jest
    .mocked(auth)
    .mockResolvedValueOnce(null as never)
    .mockResolvedValueOnce({
      ...session,
      user: { name: 'Mentor Example' },
    } as never)
  findAccess.mockResolvedValue(null)

  await expect(getViewer()).resolves.toBeNull()
  await expect(getViewer()).resolves.toBeNull()
  expect(findAccess).not.toHaveBeenCalled()
  await expect(getViewer()).resolves.toBeNull()
  expect(findAccess).toHaveBeenCalledWith(22)
})

it('returns null for a user with no memberships who is not a program owner', async () => {
  findAccess.mockResolvedValue({ user, memberships: [] })

  await expect(getViewer()).resolves.toBeNull()
})

it('returns a program owner with no memberships', async () => {
  process.env.PROGRAM_OWNER_GITHUB_IDS = '22'
  findAccess.mockResolvedValue({ user, memberships: [] })

  await expect(getViewer()).resolves.toEqual({
    actor: { id: 'user-row-id', name: 'Mentor Example' },
    githubId: 22,
    login: 'mentor-example',
    programOwner: true,
    memberships: new Map(),
  })
})

it('builds the actor from display name, falling back to login', async () => {
  findAccess
    .mockResolvedValueOnce({ user, memberships })
    .mockResolvedValueOnce({
      user: { ...user, displayName: null },
      memberships,
    })

  await expect(getViewer()).resolves.toMatchObject({
    actor: { id: 'user-row-id', name: 'Mentor Example' },
    memberships: new Map([['school-maple', 'mentor']]),
  })
  await expect(getViewer()).resolves.toMatchObject({
    actor: { id: 'user-row-id', name: 'mentor-example' },
  })
})

it('reflects a membership removed after sign-in on the next call', async () => {
  findAccess
    .mockResolvedValueOnce({ user, memberships })
    .mockResolvedValueOnce({ user, memberships: [] })

  await expect(getViewer()).resolves.not.toBeNull()
  await expect(getViewer()).resolves.toBeNull()
})

it.each(['', ' \t '])(
  'uses the GitHub login for a blank display name (%p)',
  async (displayName) => {
    findAccess.mockResolvedValue({
      user: { ...user, displayName },
      memberships,
    })

    await expect(getViewer()).resolves.toMatchObject({
      actor: { id: 'user-row-id', name: 'mentor-example' },
    })
  },
)

it('denies access when a JWT has expired (Auth.js auth resolves null)', async () => {
  jest.mocked(auth).mockResolvedValue(null as never)

  await expect(getViewer()).resolves.toBeNull()
  await expect(requireViewer()).rejects.toBeInstanceOf(UnauthorizedError)
  expect(findAccess).not.toHaveBeenCalled()
})

it('requireViewer throws UnauthorizedError where getViewer is null', async () => {
  findAccess.mockResolvedValue(null)
  await expect(requireViewer()).rejects.toBeInstanceOf(UnauthorizedError)
})
