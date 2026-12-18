import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { PeoplePage } from '@/features/schools/PeoplePage'
import { ViewerProvider } from '@/components/ViewerProvider'
import { testClientViewer } from '../helpers/viewer'

const admin = {
  userId: 'admin-1',
  githubLogin: 'maple-admin',
  displayName: 'Maple Admin',
  role: 'admin',
  lastSignInAt: null,
  addedAt: '2026-12-01T10:00:00Z',
}
const endpoint = '/api/schools/maple-grove/members'
const invitesEndpoint = '/api/schools/maple-grove/invites'
const inviteUrl = 'https://example.test/invite/sample-token'
const invite = {
  id: 'invite-1',
  schoolId: 'maple-grove',
  role: 'mentor',
  createdById: admin.userId,
  createdByName: admin.displayName,
  createdAt: '2026-12-01T10:00:00Z',
  expiresAt: '2026-12-08T10:00:00Z',
}
const json = (value: unknown, status = 200) =>
  ({ ok: status < 400, status, json: async () => value }) as Response

function renderPeople(mutation: Response, method: 'DELETE' | 'PATCH') {
  jest.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
    if (url === endpoint && !init?.method) return json([admin])
    if (url === invitesEndpoint && !init?.method) return json([])
    if (
      init?.method === method &&
      url === `${endpoint}/${admin.userId}` &&
      (method === 'DELETE' || init.body === JSON.stringify({ role: 'mentor' }))
    )
      return mutation
    throw new Error('Unexpected request')
  })
  renderAsAdmin()
}

function renderAsAdmin() {
  render(
    <ViewerProvider
      viewer={{
        ...testClientViewer(),
        memberships: [{ schoolId: 'maple-grove', role: 'admin' }],
      }}
    >
      <PeoplePage schoolId="maple-grove" schoolName="Maple Grove" />
    </ViewerProvider>,
  )
}

afterEach(() => jest.restoreAllMocks())

it('shows the last-admin error when removing the only admin', async () => {
  renderPeople(
    json({ error: 'A school needs at least one admin' }, 409),
    'DELETE',
  )
  const row = await screen.findByRole('row', { name: /Maple Admin/ })
  fireEvent.click(within(row).getByRole('button', { name: 'Remove' }))
  const dialog = screen.getByRole('dialog', {
    name: /Remove Maple Admin from Maple Grove/,
  })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Remove' }))
  expect(await within(dialog).findByRole('alert')).toHaveTextContent(
    'A school needs at least one admin',
  )
  expect(dialog).toBeVisible()
})

it('creates a mentor invite and shows the link once with copy', async () => {
  jest.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
    if (url === endpoint && !init?.method) return json([admin])
    if (url === invitesEndpoint && !init?.method) return json([])
    if (
      url === invitesEndpoint &&
      init?.method === 'POST' &&
      init.body === JSON.stringify({ role: 'mentor' })
    ) {
      return json({ invite, url: inviteUrl }, 201)
    }
    throw new Error('Unexpected request')
  })
  const writeText = jest.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText },
  })
  try {
    renderAsAdmin()
    const opener = await screen.findByRole('button', { name: 'Invite someone' })
    fireEvent.click(opener)
    const dialog = screen.getByRole('dialog', { name: 'Invite someone' })
    expect(within(dialog).getByRole('combobox', { name: 'Role' })).toHaveValue(
      'mentor',
    )
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Create invite link' }),
    )

    const link = await within(dialog).findByRole('textbox', {
      name: 'Invite link',
    })
    expect(link).toHaveValue(inviteUrl)
    expect(link).toHaveAttribute('readonly')
    expect(
      within(dialog).getByText(
        "This link works once and expires in 7 days. You won't be able to see it again.",
      ),
    ).toBeVisible()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Copy link' }))
    expect(
      await within(dialog).findByRole('button', { name: 'Copied' }),
    ).toBeVisible()
    expect(writeText).toHaveBeenCalledWith(inviteUrl)

    fireEvent.click(within(dialog).getByRole('button', { name: 'Done' }))
    expect(opener).toHaveFocus()
    expect(
      screen.getByRole('table', { name: 'Pending invites' }),
    ).toHaveTextContent('Mentor')
    fireEvent.click(opener)
    expect(
      screen.queryByRole('textbox', { name: 'Invite link' }),
    ).not.toBeInTheDocument()
  } finally {
    Reflect.deleteProperty(navigator, 'clipboard')
  }
})

it('cancels a pending invite after confirmation', async () => {
  const fetch = jest
    .spyOn(global, 'fetch')
    .mockImplementation(async (url, init) => {
      if (url === endpoint && !init?.method) return json([admin])
      if (url === invitesEndpoint && !init?.method) return json([invite])
      if (
        url === `${invitesEndpoint}/${invite.id}` &&
        init?.method === 'DELETE'
      ) {
        return json(null, 204)
      }
      throw new Error('Unexpected request')
    })
  renderAsAdmin()
  const table = await screen.findByRole('table', { name: 'Pending invites' })
  const cancel = within(table).getByRole('button', { name: 'Cancel invite' })
  fireEvent.click(cancel)
  expect(fetch.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(
    false,
  )
  const dialog = screen.getByRole('dialog', { name: 'Cancel invite?' })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel invite' }))
  await waitFor(() => expect(cancel).not.toBeInTheDocument())
  expect(screen.getByText('No pending invites.')).toBeVisible()
})

it('shows the saved role in its new group after changing it', async () => {
  renderPeople(json({ ...admin, role: 'mentor' }), 'PATCH')
  const row = await screen.findByRole('row', { name: /Maple Admin/ })
  fireEvent.click(within(row).getByRole('button', { name: 'Change role' }))
  const dialog = screen.getByRole('dialog', {
    name: 'Change role for Maple Admin',
  })
  expect(within(dialog).getByRole('combobox', { name: 'Role' })).toHaveValue(
    'admin',
  )
  fireEvent.change(within(dialog).getByRole('combobox', { name: 'Role' }), {
    target: { value: 'mentor' },
  })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save role' }))
  const mentors = await screen.findByRole('rowgroup', { name: 'Mentors' })
  expect(
    within(mentors).getByRole('rowheader', { name: /Maple Admin/ }),
  ).toBeVisible()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})
