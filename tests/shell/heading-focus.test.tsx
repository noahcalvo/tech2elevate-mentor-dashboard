import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'

import { AppFrame } from '@/components/layout/AppFrame'
import { PageHeader } from '@/components/PageHeader'
import {
  UnsavedChangesProvider,
  useReportUnsavedChanges,
} from '@/components/UnsavedChanges'
import { ViewerProvider } from '@/components/ViewerProvider'
import { testClientViewer } from '../helpers/viewer'

import type { ReactNode } from 'react'

let mockPathname = '/'
let mockSearch = ''

jest.mock('@/app/sign-in/actions', () => ({ signOutAction: jest.fn() }))
jest.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
  useSearchParams: () => new URLSearchParams(mockSearch),
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    prefetch: jest.fn(),
  }),
}))

function setViewport(narrow: boolean) {
  window.matchMedia = jest.fn().mockImplementation((query: string) => ({
    matches: narrow && query === '(max-width: 959px)',
    media: query,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
  }))
}

function frame(children: ReactNode) {
  return (
    <ViewerProvider viewer={testClientViewer()}>
      <UnsavedChangesProvider>
        <AppFrame>{children}</AppFrame>
      </UnsavedChangesProvider>
    </ViewerProvider>
  )
}

function page(title: string, extra?: ReactNode) {
  return (
    <div key={title}>
      <PageHeader title={title} />
      {extra}
    </div>
  )
}

/** Render at one URL, then return a function that commits another. */
function open(url: string, children: ReactNode) {
  const visit = (next: string) => {
    window.history.replaceState(null, '', next)
    mockPathname = window.location.pathname
    mockSearch = window.location.search
  }
  visit(url)
  const { rerender } = render(frame(children))
  return (next: string, content: ReactNode) => {
    visit(next)
    rerender(frame(content))
  }
}

const heading = (name: string) =>
  screen.getByRole('heading', { level: 1, name })

beforeEach(() => {
  setViewport(false)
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
      // Browsers send this event after close() returns.
      queueMicrotask(() => this.dispatchEvent(new Event('close')))
    },
  })
})
afterEach(() => window.history.replaceState(null, '', '/'))

it('focuses the new heading when the pathname changes', () => {
  const navigate = open('/', page('Overview'))
  act(() => screen.getByRole('link', { name: 'Students' }).focus())
  navigate('/students', page('Students'))
  expect(heading('Students')).toHaveFocus()
})

it('leaves focus alone on first load', () => {
  open('/students', page('Students'))
  expect(document.body).toHaveFocus()
})

it('leaves focus alone when only the query string changes', () => {
  const content = page('Students', <button>Filter</button>)
  const navigate = open('/students', content)
  const filter = screen.getByRole('button', { name: 'Filter' })
  act(() => filter.focus())
  navigate('/students?status=complete', content)
  expect(filter).toHaveFocus()
})

it('leaves focus alone when the destination has a hash', () => {
  const navigate = open('/curriculum/week-1', page('Week 1'))
  navigate('/curriculum#mentor-guide', page('Curriculum'))
  expect(heading('Curriculum')).not.toHaveFocus()
})

it('does not carry focus from an old heading to a hash destination', () => {
  const navigate = open('/curriculum/week-1', page('Week 1'))
  act(() => heading('Week 1').focus())
  navigate('/curriculum#mentor-guide', page('Curriculum'))
  expect(heading('Curriculum')).not.toHaveFocus()
})

it('focuses the heading instead of the menu button after a dialog link', () => {
  setViewport(true)
  const navigate = open('/', page('Overview'))
  fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
  fireEvent.click(screen.getByRole('link', { name: 'Students' }))
  navigate('/students', page('Students'))
  expect(heading('Students')).toHaveFocus()
})

it('focuses the heading when the dialog is still open as the page changes', async () => {
  setViewport(true)
  const navigate = open('/students', page('Students'))
  fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
  act(() => screen.getByRole('link', { name: 'tech2elevate' }).focus())
  navigate('/', page('Overview'))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  await waitFor(() => expect(heading('Overview')).toHaveFocus())
})

it('returns focus to the menu button when the dialog closes without navigating', () => {
  setViewport(true)
  const navigate = open('/', page('Overview'))
  navigate('/students', page('Students'))
  const menu = screen.getByRole('button', { name: 'Menu' })
  fireEvent.click(menu)
  // A real modal dialog takes focus when it opens; jsdom's stand-in doesn't.
  const close = screen.getByRole('button', { name: 'Close navigation' })
  act(() => close.focus())
  fireEvent.click(close)
  expect(menu).toHaveFocus()
})

it('focuses the heading once an unsaved changes dialog closes, then leaves the menu alone', async () => {
  setViewport(true)
  function Draft() {
    useReportUnsavedChanges(true)
    return null
  }
  const navigate = open('/students/avery', page('Avery Meadow', <Draft />))
  fireEvent.click(screen.getByRole('link', { name: 'Workspace' }))
  const stay = screen.getByRole('button', { name: 'Stay' })
  act(() => stay.focus())

  // The browser's Back button changes the page behind the dialog.
  navigate('/students', page('Students'))
  expect(heading('Students')).not.toHaveFocus()
  fireEvent.click(stay)
  await waitFor(() => expect(heading('Students')).toHaveFocus())

  const menu = screen.getByRole('button', { name: 'Menu' })
  fireEvent.click(menu)
  const close = screen.getByRole('button', { name: 'Close navigation' })
  act(() => close.focus())
  fireEvent.click(close)
  await act(async () => {})
  expect(menu).toHaveFocus()
})

it('focuses a heading that appears after the navigation', () => {
  const navigate = open('/', page('Overview'))
  act(() => screen.getByRole('link', { name: 'Students' }).focus())
  navigate('/students', null)
  navigate('/students', page('Students'))
  expect(heading('Students')).toHaveFocus()
})

it('does not steal focus for a late heading once the user has moved', () => {
  const navigate = open('/', page('Overview'))
  navigate('/students', null)
  const link = screen.getByRole('link', { name: 'Curriculum' })
  act(() => link.focus())
  navigate('/students', page('Students'))
  expect(link).toHaveFocus()
})

it('moves focus from a loading heading to its replacement', () => {
  const navigate = open('/students', page('Students'))
  navigate('/students/avery', page('Loading student'))
  expect(heading('Loading student')).toHaveFocus()
  navigate('/students/avery?lesson=week-1', page('Avery Meadow'))
  expect(heading('Avery Meadow')).toHaveFocus()
})

it('does not steal focus for a replacement heading once the user has moved', () => {
  const navigate = open('/students', page('Students'))
  navigate('/students/avery', page('Loading student'))
  const link = screen.getByRole('link', { name: 'Curriculum' })
  act(() => link.focus())
  navigate('/students/avery', page('Avery Meadow'))
  expect(link).toHaveFocus()
})

it('leaves the stage alone and focuses the heading after leaving it', () => {
  const navigate = open('/present', page('Teach'))
  act(() => heading('Teach').focus())
  navigate('/present/deck-1', <h1 tabIndex={-1}>Kickoff demo</h1>)
  expect(heading('Kickoff demo')).not.toHaveFocus()
  navigate('/present', page('Teach'))
  expect(heading('Teach')).toHaveFocus()
})
