import { act, fireEvent, render, screen } from '@testing-library/react'
import { AppFrame } from '@/components/layout/AppFrame'
import { isActiveRoute } from '@/components/layout/SideNavigation'
import { UnsavedChangesProvider } from '@/components/UnsavedChanges'
import { ViewerProvider } from '@/components/ViewerProvider'
import { testClientViewer } from '../helpers/viewer'

let mockPathname = '/'
jest.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    prefetch: jest.fn(),
  }),
}))
jest.mock('@/app/sign-in/actions', () => ({ signOutAction: jest.fn() }))
function renderFrame() {
  return render(
    <ViewerProvider viewer={testClientViewer()}>
      <UnsavedChangesProvider>
        <AppFrame>Content</AppFrame>
      </UnsavedChangesProvider>
    </ViewerProvider>,
  )
}
function narrow() {
  window.matchMedia = jest
    .fn()
    .mockImplementation((query: string) => ({
      matches: query === '(max-width: 959px)',
      media: query,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    }))
}
beforeEach(() => {
  mockPathname = '/'
  window.matchMedia = jest
    .fn()
    .mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    }))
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
})
it('links to Overview, Students and Curriculum', () => {
  renderFrame()
  for (const [name, href] of [
    ['Overview', '/'],
    ['Students', '/students'],
    ['Curriculum', '/curriculum'],
  ])
    expect(screen.getByRole('link', { name })).toHaveAttribute('href', href)
})
it('links to Teach and marks it active on the preparation page', () => {
  mockPathname = '/present'
  renderFrame()
  expect(screen.getByRole('link', { name: 'Teach' })).toHaveAttribute(
    'href',
    '/present',
  )
  expect(screen.getByRole('link', { name: 'Teach' })).toHaveAttribute(
    'aria-current',
    'page',
  )
})
it('keeps the parent section active on child pages', () => {
  mockPathname = '/students/student-1'
  renderFrame()
  expect(screen.getByRole('link', { name: 'Students' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  expect(screen.getByRole('link', { name: 'Overview' })).not.toHaveAttribute(
    'aria-current',
  )
})
it('matches routes by section without overlapping prefixes', () => {
  expect(isActiveRoute('/', '/')).toBe(true)
  expect(isActiveRoute('/', '/students')).toBe(false)
  expect(isActiveRoute('/students', '/students/abc')).toBe(true)
  expect(isActiveRoute('/students', '/students-archive')).toBe(false)
  expect(isActiveRoute('/present', '/presenter')).toBe(false)
})
it('places skip links before other controls and provides their targets', () => {
  const { container } = renderFrame()
  const links = screen.getAllByRole('link', { name: /^Skip to / })
  expect(
    Array.from(container.querySelectorAll('a[href], button')).slice(0, 2),
  ).toEqual(links)
  for (const link of links)
    expect(
      document.getElementById(link.getAttribute('href')!.slice(1)),
    ).toBeInTheDocument()
  expect(screen.getByRole('main')).toHaveAttribute('id', 'mainContent')
})
it('keeps the navigation skip target functional on narrow screens', () => {
  narrow()
  renderFrame()
  act(() => document.getElementById('mainNavigation')?.focus())
  expect(screen.getByRole('dialog', { name: 'Navigation' })).toBeInTheDocument()
})
it('closes the narrow dialog when activating the current page link', () => {
  narrow()
  renderFrame()
  const button = screen.getByRole('button', { name: 'Menu' })
  fireEvent.click(button)
  fireEvent.click(screen.getByRole('link', { name: 'Overview' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(button).toHaveFocus()
})
it('shows no Menu button on wide screens', () => {
  renderFrame()
  expect(screen.queryByRole('button', { name: 'Menu' })).not.toBeInTheDocument()
})
