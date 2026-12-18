import { fireEvent, render, screen, waitFor } from '@testing-library/react'

import { signOut } from '@/auth'
import { AppFrame } from '@/components/layout/AppFrame'
import { UnsavedChangesProvider } from '@/components/UnsavedChanges'
import { ViewerProvider } from '@/components/ViewerProvider'
import { testClientViewer } from '../helpers/viewer'

jest.mock('@/auth', () => ({ signOut: jest.fn() }))
jest.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    prefetch: jest.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
}))

beforeEach(() => {
  jest.clearAllMocks()
  window.matchMedia = jest.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
  }))
})

function renderHeader() {
  render(
    <ViewerProvider viewer={testClientViewer()}>
      <UnsavedChangesProvider>
        <AppFrame>
          <p>Content</p>
        </AppFrame>
      </UnsavedChangesProvider>
    </ViewerProvider>,
  )
}

it('shows the synthetic-data notice and reveals the full warning', () => {
  renderHeader()
  const button = screen.getByRole('button', {
    name: 'Synthetic data only — access controls not ready',
  })
  expect(button).toHaveAttribute('aria-expanded', 'false')
  fireEvent.click(button)
  expect(
    screen.getByText(
      'Anyone who can sign in and reach the app may view and edit every student; mentor-specific access controls have not been added. Use synthetic data only and do not enter real student information.',
    ),
  ).toBeVisible()
  expect(button).toHaveAttribute('aria-expanded', 'true')
  fireEvent.keyDown(button, { key: 'Escape' })
  expect(
    screen.queryByText(
      'Anyone who can sign in and reach the app may view and edit every student; mentor-specific access controls have not been added. Use synthetic data only and do not enter real student information.',
    ),
  ).not.toBeVisible()
  expect(button).toHaveFocus()
})

it('sign out submits the server action', async () => {
  renderHeader()
  fireEvent.click(screen.getByRole('button', { name: /Jordan Rivera/ }))
  fireEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }))
  await waitFor(() =>
    expect(signOut).toHaveBeenCalledWith({ redirectTo: '/sign-in' }),
  )
})
