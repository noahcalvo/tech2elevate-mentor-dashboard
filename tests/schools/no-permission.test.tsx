import { render, screen } from '@testing-library/react'
import PeopleRoute from '@/app/(workspace)/schools/[schoolId]/people/page'
import SchoolsRoute from '@/app/(workspace)/schools/page'
import { getSchoolStore } from '@/server/storage/runtime'
import { mockViewer, testViewer } from '../helpers/viewer'

jest.mock('@/server/auth', () =>
  jest
    .requireActual<typeof import('../helpers/viewer')>('../helpers/viewer')
    .viewerMock(),
)
jest.mock('@/server/storage/runtime', () => ({ getSchoolStore: jest.fn() }))
jest.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('not found')
  },
}))
jest.mock('@/features/schools/PeoplePage', () => ({
  PeoplePage: ({ schoolName }: { schoolName: string }) => (
    <h1>People at {schoolName}</h1>
  ),
}))
jest.mock('@/features/schools/SchoolsPage', () => ({
  SchoolsPage: () => <h1>Schools</h1>,
}))

const getSchool = jest.fn()

beforeEach(() => {
  getSchool.mockReset()
  getSchool.mockImplementation(async (_scope: unknown, id: string) =>
    id === 'no-such-school' ? null : { id, name: `Name of ${id}` },
  )
  jest.mocked(getSchoolStore).mockReturnValue({
    getSchool,
  } as unknown as ReturnType<typeof getSchoolStore>)
})

const people = (schoolId: string) =>
  PeopleRoute({ params: Promise.resolve({ schoolId }) })

function expectNoPermission() {
  expect(
    screen.getByRole('heading', {
      level: 1,
      name: "You don't have permission to view this page",
    }),
  ).toBeVisible()
  expect(
    screen.getByText(
      'If you need access, ask a school admin or a program owner.',
    ),
  ).toBeVisible()
  expect(
    screen.getByRole('link', { name: 'Return to this week' }),
  ).toHaveAttribute('href', '/')
}

it('explains missing permission when a mentor opens Schools', async () => {
  mockViewer(testViewer())
  render(await SchoolsRoute())
  expectNoPermission()
})

it.each(['mentor', 'admin'] as const)(
  'shows a %s the same People message for every school they cannot manage',
  async (role) => {
    mockViewer(
      testViewer({ schools: { 'own-school': 'mentor', 'admin-school': role } }),
    )
    const pages = []
    for (const id of ['own-school', 'other-school', 'no-such-school']) {
      const { container, unmount } = render(await people(id))
      expectNoPermission()
      pages.push(container.innerHTML)
      unmount()
    }
    expect(new Set(pages).size).toBe(1)
    expect(getSchool).not.toHaveBeenCalled()
  },
)

it('still opens People for an admin of the school', async () => {
  mockViewer(testViewer({ schools: { 'own-school': 'admin' } }))
  render(await people('own-school'))
  expect(
    screen.getByRole('heading', { name: 'People at Name of own-school' }),
  ).toBeVisible()
})

it('tells a program owner when a school does not exist', async () => {
  mockViewer(testViewer({ programOwner: true, schools: {} }))
  await expect(people('no-such-school')).rejects.toThrow('not found')
})
