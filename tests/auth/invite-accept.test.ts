/** @jest-environment node */
import { cookies } from 'next/headers'
import * as acceptRoute from '@/app/invite/accept/route'
import { auth } from '@/auth'
import { InviteNotValidError } from '@/server/storage/invites'
import { getInviteStore } from '@/server/storage/runtime'

jest.mock('next/headers', () => ({ cookies: jest.fn() }))
jest.mock('@/auth', () => ({ auth: jest.fn() }))
jest.mock('@/server/storage/runtime', () => ({ getInviteStore: jest.fn() }))

const token = 'x'.repeat(43)
const session = {
  user: { githubId: 22, githubLogin: 'example-mentor', name: 'Sample Mentor' },
  expires: '2100-01-01T00:00:00Z',
}
const acceptInvite = jest.fn()
const jar = new Map<string, string>()

beforeEach(() => {
  jest.resetAllMocks()
  jest.mocked(auth).mockImplementation(async () => session)
  jest
    .mocked(getInviteStore)
    .mockReturnValue({ acceptInvite } as unknown as ReturnType<
      typeof getInviteStore
    >)
  jar.set('invite_token', token)
  jest.mocked(cookies).mockResolvedValue({
    get: (name: string) =>
      jar.has(name) ? { name, value: jar.get(name) } : undefined,
    set: (name: string, value: string, options: { maxAge?: number }) => {
      if (options.maxAge === 0) jar.delete(name)
      else jar.set(name, value)
    },
  } as Awaited<ReturnType<typeof cookies>>)
})

async function expectRedirect(location: string) {
  const response = await acceptRoute.GET()
  expect(response.status).toBe(307)
  expect(response.headers.get('location')).toBe(location)
  expect(jar.has('invite_token')).toBe(false)
}

it('redirects to sign-in without a session', async () => {
  jest.mocked(auth).mockImplementation(async () => null)
  await expectRedirect('/sign-in')
  expect(acceptInvite).not.toHaveBeenCalled()
})

it('redirects to sign-in for a session lacking a GitHub login', async () => {
  jest
    .mocked(auth)
    .mockImplementation(async () => ({ ...session, user: { githubId: 22 } }))
  await expectRedirect('/sign-in')
  expect(acceptInvite).not.toHaveBeenCalled()
})

it('accepts and redirects to the school, clearing the cookie', async () => {
  acceptInvite.mockImplementation(async (received, github) => {
    if (
      received !== token ||
      github.githubId !== 22 ||
      github.login !== 'example-mentor' ||
      github.name !== 'Sample Mentor'
    )
      throw new InviteNotValidError()
    return { schoolId: 'school-maple', alreadyMember: false }
  })
  await expectRedirect('/?school=school-maple')
})

it('redirects to the invalid page for a bad cookie', async () => {
  acceptInvite.mockRejectedValue(new InviteNotValidError())
  await expectRedirect('/invite/invalid')
})

it('redirects to the invalid page without a cookie', async () => {
  jar.delete('invite_token')
  await expectRedirect('/invite/invalid')
  expect(acceptInvite).not.toHaveBeenCalled()
})

it('flags already-member', async () => {
  acceptInvite.mockResolvedValue({
    schoolId: 'school-maple',
    alreadyMember: true,
  })
  await expectRedirect('/?school=school-maple&invite=already-member')
})

it('does not consume an invite for a HEAD request', async () => {
  acceptInvite.mockResolvedValue({
    schoolId: 'school-maple',
    alreadyMember: false,
  })
  const response = acceptRoute.HEAD()
  expect(response.status).toBe(204)
  expect(acceptInvite).not.toHaveBeenCalled()
  expect(jar.has('invite_token')).toBe(true)
})
