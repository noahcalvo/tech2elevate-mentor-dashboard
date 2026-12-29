import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { useState } from 'react'

import { SideNavigation } from '../../src/components/layout/SideNavigation'
import { NavMenuProvider } from '../../src/components/layout/NavMenu'
import {
  UnsavedChangesProvider,
  useConfirmLeave,
  useReportUnsavedChanges,
} from '../../src/components/UnsavedChanges'
import { StudentReviewPage } from '../../src/features/students/review/StudentReviewPage'
import { ViewerProvider } from '@/components/ViewerProvider'
import { testClientViewer } from '../helpers/viewer'
import { AppFrame } from '@/components/layout/AppFrame'
jest.mock('@/app/sign-in/actions', () => ({ signOutAction: jest.fn() }))

const mockPush = jest.fn()
jest.mock('next/navigation', () => ({
  usePathname: () => '/students/student-1',
  useRouter: () => ({ push: mockPush, replace: jest.fn() }),
  useSearchParams: () => new URLSearchParams('lesson=week-1'),
}))

const student = {
  id: 'student-1',
  name: 'Avery Chen',
  mentorName: 'Jordan Rivera',
  schoolId: 'school-maple',
}

beforeEach(() => mockPush.mockClear())
afterEach(() => jest.restoreAllMocks())

function renderStudentWithNavigation() {
  jest.spyOn(global, 'fetch').mockImplementation(
    async (url) =>
      ({
        ok: true,
        json: async () =>
          url === '/api/schools'
            ? [
                {
                  id: 'school-maple',
                  name: 'Maple Grove',
                  currentLessonId: 'week-1',
                },
              ]
            : url === '/api/roster?school=school-maple'
              ? { schools: [], students: [] }
              : { student, reviews: [], audit: [] },
      }) as Response,
  )
  render(
    <ViewerProvider viewer={testClientViewer()}>
      <UnsavedChangesProvider>
        <NavMenuProvider>
          <SideNavigation />
          <StudentReviewPage id="student-1" />
        </NavMenuProvider>
      </UnsavedChangesProvider>
    </ViewerProvider>,
  )
}

function LeaveCheck({ dirty = false }: { dirty?: boolean }) {
  const confirmLeave = useConfirmLeave(dirty)
  const [result, setResult] = useState('pending')
  return (
    <>
      <button
        onClick={() =>
          void confirmLeave().then((allowed) => setResult(String(allowed)))
        }
      >
        Check
      </button>
      <p>{result}</p>
    </>
  )
}

it('asks with a dialog before the side navigation leaves unsaved changes', async () => {
  jest.spyOn(window, 'confirm').mockReturnValue(false)
  renderStudentWithNavigation()
  const lesson = await screen.findByRole('region', { name: 'Kickoff' })
  fireEvent.click(within(lesson).getByRole('radio', { name: 'Developing' }))

  const students = within(
    screen.getByRole('navigation', { name: 'Primary Navigation' }),
  ).getByRole('link', { name: 'Students' })
  expect(fireEvent.click(students)).toBe(false)
  const dialog = await screen.findByRole('dialog', {
    name: 'Discard unsaved changes?',
  })
  expect(
    within(dialog).getByText(
      'Your changes have not been saved. If you leave now, they will be lost.',
    ),
  ).toBeInTheDocument()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Stay' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(mockPush).not.toHaveBeenCalled()

  fireEvent.click(students)
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: 'Discard changes',
    }),
  )
  await waitFor(() => expect(mockPush).toHaveBeenCalledTimes(1))
  expect(mockPush).toHaveBeenCalledWith('/students')
})

function renderDirtyShell() {
  function DirtyPage() {
    useReportUnsavedChanges(true)
    return <p>Draft</p>
  }
  render(
    <ViewerProvider viewer={testClientViewer()}>
      <UnsavedChangesProvider>
        <AppFrame>
          <DirtyPage />
        </AppFrame>
      </UnsavedChangesProvider>
    </ViewerProvider>,
  )
  return within(screen.getByRole('navigation', { name: 'Breadcrumb' }))
}

it('guards the top bar breadcrumb link when there are unsaved changes', async () => {
  const breadcrumb = renderDirtyShell()
  const link = breadcrumb.getByRole('link', { name: 'Workspace' })
  expect(fireEvent.click(link)).toBe(false)
  const dialog = await screen.findByRole('dialog', {
    name: 'Discard unsaved changes?',
  })
  expect(dialog).toBeVisible()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Stay' }))
  expect(link).toHaveFocus()
})

it('does not ask to discard changes when the current breadcrumb label is clicked', () => {
  const breadcrumb = renderDirtyShell()
  expect(fireEvent.click(breadcrumb.getByText('Students'))).toBe(true)
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('lets clean pages navigate without asking', async () => {
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false)
  renderStudentWithNavigation()
  await screen.findByRole('region', { name: 'Kickoff' })
  const students = within(
    screen.getByRole('navigation', { name: 'Primary Navigation' }),
  ).getByRole('link', { name: 'Students' })
  let wasPrevented = true
  students.addEventListener(
    'click',
    (event) => {
      wasPrevented = event.defaultPrevented
      event.preventDefault()
    },
    { once: true },
  )
  fireEvent.click(students)
  expect(wasPrevented).toBe(false)
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(confirm).not.toHaveBeenCalled()
})

it('resolves a leave check immediately when nothing is unsaved', async () => {
  render(
    <UnsavedChangesProvider>
      <LeaveCheck />
    </UnsavedChangesProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Check' }))
  expect(await screen.findByText('true')).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('resolves dirty in-page leave checks according to the dialog choice', async () => {
  render(
    <UnsavedChangesProvider>
      <LeaveCheck dirty />
    </UnsavedChangesProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Check' }))
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: 'Stay',
    }),
  )
  expect(await screen.findByText('false')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Check' }))
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: 'Discard changes',
    }),
  )
  expect(await screen.findByText('true')).toBeInTheDocument()
})

it('uses native confirmation for dirty leave checks without a provider', async () => {
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false)
  render(<LeaveCheck dirty />)
  fireEvent.click(screen.getByRole('button', { name: 'Check' }))
  expect(await screen.findByText('false')).toBeInTheDocument()
  expect(confirm).toHaveBeenCalledWith(
    'Leave without saving your review changes?',
  )
  confirm.mockReturnValue(true)
  fireEvent.click(screen.getByRole('button', { name: 'Check' }))
  expect(await screen.findByText('true')).toBeInTheDocument()
})

it('resolves repeated dirty leave checks after dismissing the dialog', async () => {
  function DirtyPage() {
    useReportUnsavedChanges(true)
    return <LeaveCheck />
  }
  render(
    <UnsavedChangesProvider>
      <DirtyPage />
    </UnsavedChangesProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Check' }))
  fireEvent.click(screen.getByRole('button', { name: 'Stay' }))
  expect(await screen.findByText('false')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Check' }))
  fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }))
  expect(await screen.findByText('true')).toBeInTheDocument()
})

it('asks before browser Back or Forward leaves unsaved changes', async () => {
  const navigation = Object.assign(new EventTarget(), {
    currentEntry: { key: 'student', index: 1 },
    traverseTo: jest.fn(() => ({
      committed: Promise.resolve(),
      finished: Promise.resolve(),
    })),
  })
  Object.defineProperty(window, 'navigation', {
    configurable: true,
    value: navigation,
  })
  function back() {
    const event = Object.assign(new Event('navigate', { cancelable: true }), {
      navigationType: 'traverse',
      destination: { key: 'students', sameDocument: true },
    })
    act(() => {
      navigation.dispatchEvent(event)
    })
    return event
  }
  function Page({ dirty }: { dirty: boolean }) {
    useReportUnsavedChanges(dirty)
    return <p>Draft</p>
  }
  try {
    const { rerender } = render(
      <UnsavedChangesProvider>
        <Page dirty={false} />
      </UnsavedChangesProvider>,
    )
    expect(back().defaultPrevented).toBe(false)
    rerender(
      <UnsavedChangesProvider>
        <Page dirty />
      </UnsavedChangesProvider>,
    )
    expect(back().defaultPrevented).toBe(true)
    const dialog = await screen.findByRole('dialog', {
      name: 'Discard unsaved changes?',
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Stay' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    expect(navigation.traverseTo).not.toHaveBeenCalled()

    back()
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Discard changes',
      }),
    )
    await waitFor(() =>
      expect(navigation.traverseTo).toHaveBeenCalledWith('students'),
    )
  } finally {
    Reflect.deleteProperty(window, 'navigation')
  }
})
