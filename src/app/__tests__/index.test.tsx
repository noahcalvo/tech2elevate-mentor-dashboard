import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'
import { ViewerProvider } from '@/components/ViewerProvider'
import { testClientViewer } from '../../../tests/helpers/viewer'
import HomePage from '../(workspace)/page'

jest.mock('next/navigation', () => ({
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ replace: jest.fn() }),
}))

afterEach(() => jest.restoreAllMocks())

it('renders Overview and offers school management to an unassigned program owner', async () => {
  window.localStorage.clear()
  jest
    .spyOn(global, 'fetch')
    .mockResolvedValue({ ok: true, json: async () => [] } as Response)
  render(
    <ViewerProvider
      viewer={{ ...testClientViewer(), memberships: [], programOwner: true }}
    >
      <HomePage />
    </ViewerProvider>,
  )
  expect(
    screen.getByRole('heading', { level: 1, name: 'Overview' }),
  ).toBeInTheDocument()
  expect(
    await screen.findByText(
      "You're not assigned to a school yet. Ask a school admin for an invite link.",
    ),
  ).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Manage schools' })).toHaveAttribute(
    'href',
    '/schools',
  )
})
