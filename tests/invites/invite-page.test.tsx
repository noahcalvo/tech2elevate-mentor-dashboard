import { render, screen } from '@testing-library/react'
import InviteTokenPage from '@/app/invite/[token]/page'
import InvalidInvitePage from '@/app/invite/invalid/page'
import { getInviteStore } from '@/server/storage/runtime'

jest.mock('next/server', () => ({ connection: async () => {} }))
jest.mock('@/app/invite/actions', () => ({ continueWithGithub: jest.fn() }))
jest.mock('@/server/storage/runtime', () => ({ getInviteStore: jest.fn() }))

const token = 'sample-token'
const params = Promise.resolve({ token })

function setInviteLookup(
  invite: Awaited<
    ReturnType<ReturnType<typeof getInviteStore>['findValidInvite']>
  >,
) {
  const findValidInvite = jest.fn(async () => invite)
  jest
    .mocked(getInviteStore)
    .mockReturnValue({ findValidInvite } as ReturnType<typeof getInviteStore>)
  return findValidInvite
}

it.each([
  ['mentor', "You've been invited as a mentor."],
  ['admin', "You've been invited as an admin."],
] as const)(
  'shows school and role for a valid invite (%s)',
  async (role, message) => {
    const lookup = setInviteLookup({
      id: 'invite-1',
      schoolId: 'maple-grove',
      schoolName: 'Maple Grove',
      role,
    })

    render(await InviteTokenPage({ params }))

    expect(lookup).toHaveBeenCalledWith(token)
    expect(
      screen.getByRole('heading', { name: 'Join Maple Grove on tech2elevate' }),
    ).toBeVisible()
    expect(screen.getByText(message)).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Continue with GitHub' }),
    ).toBeVisible()
  },
)

it('shows the invalid message for a bad token', async () => {
  setInviteLookup(null)
  const message =
    "This invite link isn't valid anymore. Ask a school admin for a new one."

  const { unmount } = render(await InviteTokenPage({ params }))

  expect(screen.getByText(message)).toBeVisible()
  expect(
    screen.queryByRole('button', { name: 'Continue with GitHub' }),
  ).not.toBeInTheDocument()
  unmount()

  render(<InvalidInvitePage />)
  expect(screen.getByText(message)).toBeVisible()
})
