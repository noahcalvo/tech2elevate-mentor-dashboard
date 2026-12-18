import { fireEvent, render, screen } from '@testing-library/react'
import { AppFrame } from '@/components/layout/AppFrame'
import { UnsavedChangesProvider } from '@/components/UnsavedChanges'
import { ViewerProvider } from '@/components/ViewerProvider'
import { testClientViewer } from '../helpers/viewer'
import type { ClientViewer } from '@/components/ViewerProvider'

let search = ''
jest.mock('next/navigation', () => ({
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(search),
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    prefetch: jest.fn(),
  }),
}))
jest.mock('@/app/sign-in/actions', () => ({ signOutAction: jest.fn() }))

function renderFrame(viewer: ClientViewer = testClientViewer()) {
  return render(
    <ViewerProvider viewer={viewer}>
      <UnsavedChangesProvider>
        <AppFrame>Content</AppFrame>
      </UnsavedChangesProvider>
    </ViewerProvider>,
  )
}

beforeEach(() => {
  search = ''
  window.matchMedia = jest.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
  }))
})

it('shows People only to admins, choosing the requested admin school or the first admin school', () => {
  const viewer = {
    ...testClientViewer(),
    memberships: [
      { schoolId: 'first', role: 'admin' as const },
      { schoolId: 'second', role: 'admin' as const },
      { schoolId: 'third', role: 'mentor' as const },
    ],
  }
  search = 'school=second'
  const { unmount } = renderFrame(viewer)
  expect(screen.getByRole('link', { name: 'People' })).toHaveAttribute(
    'href',
    '/schools/second/people',
  )
  unmount()
  search = 'school=third'
  const fallback = renderFrame(viewer)
  expect(screen.getByRole('link', { name: 'People' })).toHaveAttribute(
    'href',
    '/schools/first/people',
  )
  fallback.unmount()
  renderFrame()
  expect(screen.queryByRole('link', { name: 'People' })).not.toBeInTheDocument()
})

it('shows Schools only to program owners', () => {
  const first = renderFrame()
  expect(
    screen.queryByRole('link', { name: 'Schools' }),
  ).not.toBeInTheDocument()
  first.unmount()
  renderFrame({ ...testClientViewer(), programOwner: true })
  expect(screen.getByRole('link', { name: 'Schools' })).toHaveAttribute(
    'href',
    '/schools',
  )
})

it('opens the navigation dialog from Menu below 960px and returns focus on close', () => {
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    value: function (this: HTMLDialogElement) {
      this.setAttribute('open', '')
    },
  })
  Object.defineProperty(HTMLDialogElement.prototype, 'close', {
    configurable: true,
    value: function (this: HTMLDialogElement) {
      this.removeAttribute('open')
    },
  })
  window.matchMedia = jest.fn().mockImplementation((query: string) => ({
    matches: query === '(max-width: 959px)',
    media: query,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
  }))
  renderFrame()
  const opener = screen.getByRole('button', { name: 'Menu' })
  // Simulate Safari: the clicked button is not the active element.
  fireEvent.click(opener)
  expect(screen.getByRole('dialog', { name: 'Navigation' })).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Close navigation' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(opener).toHaveFocus()
})
