/** @jest-environment node */
import { continueWithGithub } from '@/app/invite/actions'
import { signIn } from '@/auth'
import { setInviteCookie } from '@/server/invites/cookie'
import { getInviteStore } from '@/server/storage/runtime'

jest.mock('next/navigation', () => ({
  redirect: (target: string) => {
    throw new Error(`Redirect to ${target}`)
  },
}))
jest.mock('@/auth', () => ({ signIn: jest.fn() }))
jest.mock('@/server/invites/cookie', () => ({ setInviteCookie: jest.fn() }))
jest.mock('@/server/storage/runtime', () => ({ getInviteStore: jest.fn() }))

const findValidInvite = jest.fn()

beforeEach(() => {
  jest.resetAllMocks()
  jest
    .mocked(getInviteStore)
    .mockReturnValue({ findValidInvite } as ReturnType<typeof getInviteStore>)
})

it.each(['too-short', `${'a'.repeat(42)}!`])(
  'redirects an invalid-format token without looking it up or setting the cookie (%s)',
  async (token) => {
    await expect(continueWithGithub(token)).rejects.toThrow(
      'Redirect to /invite/invalid',
    )

    expect(getInviteStore).not.toHaveBeenCalled()
    expect(setInviteCookie).not.toHaveBeenCalled()
    expect(signIn).not.toHaveBeenCalled()
  },
)

it('sets the invite cookie before starting GitHub sign-in for a valid pending token', async () => {
  const token = 'a'.repeat(43)
  findValidInvite.mockResolvedValue({
    id: 'invite-1',
    schoolId: 'maple-grove',
    schoolName: 'Maple Grove',
    role: 'mentor',
  })

  await continueWithGithub(token)

  expect(findValidInvite).toHaveBeenCalledWith(token)
  expect(setInviteCookie).toHaveBeenCalledWith(token)
  expect(signIn).toHaveBeenCalledWith('github', {
    redirectTo: '/invite/accept',
  })
  expect(jest.mocked(setInviteCookie).mock.invocationCallOrder[0]).toBeLessThan(
    jest.mocked(signIn).mock.invocationCallOrder[0],
  )
})
