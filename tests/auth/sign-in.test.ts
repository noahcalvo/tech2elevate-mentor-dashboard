import NextAuth from 'next-auth'

import { authCallbacks } from '@/auth'
import { cookies } from 'next/headers'
import { getInviteStore, getUserStore } from '@/server/storage/runtime'

import type { Account } from 'next-auth'

jest.mock('next-auth', () => ({
  __esModule: true,
  default: jest.fn(() => ({})),
}))
jest.mock('next-auth/providers/github', () => ({
  __esModule: true,
  default: jest.fn(),
}))
jest.mock('next/headers', () => ({ cookies: jest.fn() }))
jest.mock('@/server/storage/runtime', () => ({
  getUserStore: jest.fn(),
  getInviteStore: jest.fn(),
}))

const profile = { id: '22', login: 'mentor-example', name: 'Mentor Example' }
const account: Account = {
  provider: 'github',
  type: 'oauth',
  providerAccountId: '22',
}
const user = {
  id: 'user-row-id',
  githubId: 22,
  githubLogin: 'mentor-example',
  displayName: 'Mentor Example',
}
const github = { githubId: 22, login: 'mentor-example', name: 'Mentor Example' }
const recordSignIn = jest.fn()
const findAccess = jest.fn()
const findValidInvite = jest.fn()
const tokenValue = 'x'.repeat(43)

function withInviteCookie(token?: string) {
  jest.mocked(cookies).mockResolvedValue({
    get: (name: string) =>
      name === 'invite_token' && token ? { name, value: token } : undefined,
  } as Awaited<ReturnType<typeof cookies>>)
}

beforeEach(() => {
  recordSignIn.mockReset()
  findAccess.mockReset()
  findValidInvite.mockReset()
  withInviteCookie()
  jest.replaceProperty(process, 'env', {
    ...process.env,
    PROGRAM_OWNER_GITHUB_IDS: '',
  })
  jest.mocked(getUserStore).mockReturnValue({ recordSignIn, findAccess })
  jest
    .mocked(getInviteStore)
    .mockReturnValue({ findValidInvite } as unknown as ReturnType<
      typeof getInviteStore
    >)
})

afterEach(() => jest.restoreAllMocks())

it('configures 12-hour JWT sessions and uses the public sign-in page for errors', () => {
  expect(NextAuth).toHaveBeenCalledWith(
    expect.objectContaining({
      session: { strategy: 'jwt', maxAge: 43200 },
      pages: { signIn: '/sign-in', error: '/sign-in' },
    }),
  )
})

it.each([null, user])(
  'refuses an uninvited GitHub account (existing user: %p)',
  async (recordedUser) => {
    recordSignIn.mockResolvedValue(recordedUser)
    findAccess.mockResolvedValue({ user, memberships: [] })

    await expect(
      authCallbacks.signIn({ user: {}, account, profile }),
    ).resolves.toBe(false)
    expect(recordSignIn).toHaveBeenCalledWith(github, {
      createIfMissing: false,
    })
  },
)

it('allows a member and records the sign-in', async () => {
  recordSignIn.mockResolvedValue(user)
  findAccess.mockResolvedValue({
    user,
    memberships: [{ schoolId: 'school-maple', role: 'mentor' }],
  })

  await expect(
    authCallbacks.signIn({ user: {}, account, profile }),
  ).resolves.toBe(true)
  expect(recordSignIn).toHaveBeenCalledWith(github, { createIfMissing: false })
})

it('allows and creates a configured program owner', async () => {
  process.env.PROGRAM_OWNER_GITHUB_IDS = '22'
  recordSignIn.mockResolvedValue(user)

  await expect(
    authCallbacks.signIn({ user: {}, account, profile }),
  ).resolves.toBe(true)
  expect(recordSignIn).toHaveBeenCalledWith(github, { createIfMissing: true })
})

it('allows an uninvited GitHub account carrying a valid invite cookie and creates the user', async () => {
  withInviteCookie(tokenValue)
  findValidInvite.mockImplementation(async (token) =>
    token === tokenValue
      ? {
          id: 'invite-one',
          schoolId: 'school-maple',
          schoolName: 'Maple Grove',
          role: 'mentor',
        }
      : null,
  )
  recordSignIn.mockResolvedValue(user)
  await expect(
    authCallbacks.signIn({ user: {}, account, profile }),
  ).resolves.toBe(true)
  expect(recordSignIn).toHaveBeenCalledWith(github, { createIfMissing: true })
})

it('refuses with an invalid or missing invite cookie', async () => {
  findValidInvite.mockResolvedValue(null)
  recordSignIn.mockResolvedValue(null)
  withInviteCookie(tokenValue)
  await expect(
    authCallbacks.signIn({ user: {}, account, profile }),
  ).resolves.toBe(false)
  withInviteCookie()
  await expect(
    authCallbacks.signIn({ user: {}, account, profile }),
  ).resolves.toBe(false)
  expect(recordSignIn).toHaveBeenNthCalledWith(1, github, {
    createIfMissing: false,
  })
  expect(recordSignIn).toHaveBeenNthCalledWith(2, github, {
    createIfMissing: false,
  })
})

it('stores the GitHub login in the token and session', async () => {
  const token = await authCallbacks.jwt({
    token: {},
    profile,
    user: {},
    account,
    trigger: 'signIn',
  })
  expect(token).toEqual({ githubId: 22, githubLogin: 'mentor-example' })

  const session = {
    expires: '2100-01-01T00:00:00Z',
    user: { name: 'Mentor Example' },
  }
  const result = await authCallbacks.session({ session, token } as Parameters<
    typeof authCallbacks.session
  >[0])
  expect(result.user.githubId).toBe(22)
  expect(result.user.githubLogin).toBe('mentor-example')
})
