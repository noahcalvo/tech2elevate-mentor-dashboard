/** @jest-environment node */
import { cookies } from 'next/headers'
import { clearInviteCookie, setInviteCookie } from '@/server/invites/cookie'

jest.mock('next/headers', () => ({ cookies: jest.fn() }))

const set = jest.fn()

beforeEach(() => {
  set.mockClear()
  jest
    .mocked(cookies)
    .mockResolvedValue({ set } as Awaited<ReturnType<typeof cookies>>)
})

afterEach(() => jest.restoreAllMocks())

it.each([
  ['production', true],
  ['development', false],
  ['test', false],
] as const)(
  'sets a short-lived invite cookie in %s',
  async (environment, secure) => {
    jest.replaceProperty(process, 'env', {
      ...process.env,
      NODE_ENV: environment,
    })

    await setInviteCookie('test-invite-token')

    expect(set).toHaveBeenCalledWith('invite_token', 'test-invite-token', {
      httpOnly: true,
      sameSite: 'lax',
      secure,
      path: '/',
      maxAge: 600,
    })
  },
)

it('clears the same root-scoped invite cookie', async () => {
  await clearInviteCookie()

  expect(set).toHaveBeenCalledWith(
    'invite_token',
    '',
    expect.objectContaining({ path: '/', maxAge: 0 }),
  )
})
