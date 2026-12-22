import { fireEvent, render, screen, within } from '@testing-library/react'
import { SchoolsPage } from '@/features/schools/SchoolsPage'

afterEach(() => jest.restoreAllMocks())

it('lists each school with its admin and student counts', async () => {
  jest.spyOn(global, 'fetch').mockResolvedValue(
    new Response(
      JSON.stringify([
        {
          id: 'maple-grove',
          name: 'Maple Grove',
          adminCount: 1,
          studentCount: 2,
        },
      ]),
    ),
  )
  render(<SchoolsPage />)
  const row = await screen.findByRole('row', { name: /Maple Grove/ })
  expect(within(row).getByRole('cell', { name: '1' })).toBeVisible()
  expect(within(row).getByRole('cell', { name: '2' })).toBeVisible()
  expect(
    within(row).getByRole('link', { name: 'Maple Grove' }),
  ).toHaveAttribute('href', '/schools/maple-grove/people')
})

it.each([403, 404])(
  'explains missing permission when the list is refused (HTTP %i)',
  async (status) => {
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response(null, { status }))
    render(<SchoolsPage />)
    expect(
      await screen.findByRole('heading', {
        name: "You don't have permission to view this page",
      }),
    ).toBeVisible()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  },
)

const school = {
  id: 'cedar-hill',
  name: 'Cedar Hill',
  currentLessonId: 'week-1',
}
const inviteUrl = 'https://example.test/invite/admin-token'
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status })

async function submitSchool(response: Response) {
  jest.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
    if (url === '/api/program/schools' && !init?.method) return json([])
    if (
      url === '/api/program/schools' &&
      init?.method === 'POST' &&
      init.body === JSON.stringify({ name: school.name })
    ) {
      return response
    }
    throw new Error('Unexpected request')
  })
  render(<SchoolsPage />)
  await screen.findByText('No schools have been created yet.')
  fireEvent.click(screen.getByRole('button', { name: 'Create school' }))
  const dialog = screen.getByRole('dialog', { name: 'Create school' })
  fireEvent.change(
    within(dialog).getByRole('textbox', { name: 'School name' }),
    { target: { value: school.name } },
  )
  fireEvent.click(within(dialog).getByRole('button', { name: 'Create school' }))
  return dialog
}

it('creates a school and shows its admin invite link', async () => {
  const dialog = await submitSchool(
    json(
      {
        school,
        adminInvite: {
          url: inviteUrl,
          invite: {
            id: 'invite-1',
            schoolId: school.id,
            role: 'admin',
            createdById: 'owner-1',
            createdByName: 'Program Owner',
            createdAt: '2026-12-01T10:00:00Z',
            expiresAt: '2026-12-08T10:00:00Z',
          },
        },
      },
      201,
    ),
  )
  expect(
    await within(dialog).findByRole('textbox', { name: 'Invite link' }),
  ).toHaveValue(inviteUrl)
  expect(
    within(dialog).getByRole('button', { name: 'Copy link' }),
  ).toBeVisible()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Done' }))
  const row = screen.getByRole('row', { name: /Cedar Hill/ })
  expect(within(row).getByRole('link')).toHaveAttribute(
    'href',
    '/schools/cedar-hill/people',
  )
  expect(
    within(row)
      .getAllByRole('cell')
      .map((cell) => cell.textContent),
  ).toEqual(['0', '0'])
})

it('shows the duplicate-name error', async () => {
  const dialog = await submitSchool(
    json({ error: 'A school with this name already exists' }, 409),
  )
  expect(await within(dialog).findByRole('alert')).toHaveTextContent(
    'A school with this name already exists',
  )
  expect(
    within(dialog).getByRole('textbox', { name: 'School name' }),
  ).toHaveValue(school.name)
})

it('explains missing permission when access is lost before creating a school', async () => {
  let allowed = true
  jest.spyOn(global, 'fetch').mockImplementation(async (_url, init) => {
    if (init?.method === 'POST') allowed = false
    return allowed ? json([]) : json({ error: 'Not allowed' }, 403)
  })
  render(<SchoolsPage />)
  fireEvent.click(await screen.findByRole('button', { name: 'Create school' }))
  const dialog = screen.getByRole('dialog', { name: 'Create school' })
  fireEvent.change(
    within(dialog).getByRole('textbox', { name: 'School name' }),
    { target: { value: school.name } },
  )
  fireEvent.click(within(dialog).getByRole('button', { name: 'Create school' }))
  expect(
    await screen.findByRole('heading', {
      name: "You don't have permission to view this page",
    }),
  ).toBeVisible()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})
