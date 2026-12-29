import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'

import { UnsavedChangesProvider } from '../../src/components/UnsavedChanges'
import { StudentReviewPage } from '../../src/features/students/review/StudentReviewPage'
import { expectNoTeachingControls } from '../helpers/noTeachingControls'

const mockReplace = jest.fn((href: string) => {
  window.history.replaceState(null, '', href)
  window.dispatchEvent(new Event('test-route'))
})
const mockPush = jest.fn()
const router = { replace: mockReplace, push: mockPush }
jest.mock('next/navigation', () => {
  const React = jest.requireActual('react')
  return {
    useRouter: () => router,
    usePathname: () => window.location.pathname,
    useSearchParams: () => {
      const search = React.useSyncExternalStore(
        (notify: () => void) => {
          window.addEventListener('test-route', notify)
          return () => window.removeEventListener('test-route', notify)
        },
        () => window.location.search,
        () => '',
      )
      return new URLSearchParams(search)
    },
  }
})

const student = {
  id: 'avery',
  name: 'Avery Chen',
  mentorName: 'Jordan Rivera',
  schoolId: 'school-maple',
}
const detail = { student, reviews: [], audit: [] }
const schools = [
  { id: 'school-maple', name: 'Maple Grove', currentLessonId: 'week-4' },
]
const response = (value: unknown) =>
  ({ ok: true, json: async () => value }) as Response
let studentResponses: Response[]
let putResponses: Response[]
let patchResponses: Response[]
let deleteResponses: Response[]

beforeEach(() => {
  window.history.replaceState(null, '', '/students/avery?lesson=week-1')
  sessionStorage.clear()
  mockReplace.mockClear()
  mockPush.mockClear()
  studentResponses = [response(detail)]
  putResponses = []
  patchResponses = []
  deleteResponses = []
  jest.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
    if (url === '/api/schools') return response(schools)
    if (url === '/api/roster?school=school-maple') {
      return response({
        schools,
        students: [
          student,
          { ...student, id: 'elijah', name: 'Elijah Brooks' },
        ],
      })
    }
    if (init?.method === 'PUT') return putResponses.shift() ?? response({})
    if (init?.method === 'PATCH') return patchResponses.shift() ?? response({})
    if (init?.method === 'DELETE') {
      return deleteResponses.shift() ?? response({})
    }
    return studentResponses.shift() ?? response(detail)
  })
})
afterEach(() => jest.restoreAllMocks())

function show(search = '?lesson=week-1') {
  window.history.replaceState(null, '', `/students/avery${search}`)
  return render(
    <UnsavedChangesProvider>
      <StudentReviewPage id="avery" />
    </UnsavedChangesProvider>,
  )
}
async function tab(name: string) {
  // The router update follows the asynchronous leave check.
  await act(async () => {
    fireEvent.click(screen.getByRole('tab', { name }))
  })
}
async function discard() {
  const dialog = await screen.findByRole('dialog', {
    name: 'Discard unsaved changes?',
  })
  // The dialog resolves the pending navigation asynchronously.
  await act(async () => {
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Discard changes' }),
    )
  })
}

it("opens the school's active week even when an earlier lesson is incomplete", async () => {
  show('')
  expect(await screen.findByText('Week 4 · Current lesson')).toBeInTheDocument()
  await waitFor(() =>
    expect(mockReplace).toHaveBeenCalledWith('/students/avery?lesson=week-4'),
  )
})

it('opens an explicitly linked earlier week with a way back', async () => {
  show('?lesson=week-2')
  expect(
    await screen.findByText("Week 2 · Not Maple Grove's current week"),
  ).toBeInTheDocument()
  expect(
    screen.getByRole('link', { name: 'Return to current week' }),
  ).toHaveAttribute('href', '/students/avery?lesson=week-4')
})

it('falls back to the active week for an unknown lesson in the link', async () => {
  show('?lesson=week-99')
  expect(await screen.findByText('Week 4 · Current lesson')).toBeInTheDocument()
  await waitFor(() =>
    expect(mockReplace).toHaveBeenCalledWith('/students/avery?lesson=week-4'),
  )
})

it.each([
  ['?lesson=week-2', 'week-2', 'Week 2'],
  ['', 'week-1', 'Week 1'],
])(
  'keeps the review usable when schools fail (%s)',
  async (search, lesson, week) => {
    const originalFetch = jest.mocked(fetch).getMockImplementation()!
    jest
      .mocked(fetch)
      .mockImplementation(async (url, init) =>
        url === '/api/schools'
          ? ({ ok: false, status: 500 } as Response)
          : originalFetch(url, init),
      )
    show(search)
    expect(
      await screen.findByRole('heading', { name: 'Avery Chen' }),
    ).toBeVisible()
    expect(screen.getByText(week)).toBeVisible()
    expect(
      screen.getByText("The school's current week couldn't be loaded."),
    ).toBeVisible()
    expect(screen.getByRole('combobox', { name: 'Change lesson' })).toHaveValue(
      lesson,
    )
    expect(screen.getByRole('button', { name: 'Save review' })).toBeVisible()
    expect(screen.queryByText(/Current lesson/)).not.toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: 'Return to current week' }),
    ).not.toBeInTheDocument()
    await tab('Progress')
    expect(
      await screen.findByRole('heading', { name: 'Lesson progress' }),
    ).toBeVisible()
    expect(screen.queryByText('Current week')).not.toBeInTheDocument()
  },
)

it.each([
  [404, 'This student could not be found. They may have been archived.'],
  [401, 'Your session has ended. Sign in again to view this student.'],
])(
  'shows a safe message for student request status %i',
  async (status, message) => {
    studentResponses = [{ ok: false, status } as Response]
    show()
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(
      screen.getByRole('link', { name: 'Return to students' }),
    ).toHaveAttribute('href', '/students')
  },
)

it('shows name, school and mentor without editing inputs on the Review tab', async () => {
  show()
  expect(
    await screen.findByRole('heading', { level: 1, name: 'Avery Chen' }),
  ).toBeInTheDocument()
  expect(
    screen.getByText('Maple Grove · Mentor: Jordan Rivera'),
  ).toBeInTheDocument()
  expect(
    screen.queryByRole('textbox', { name: 'Student name' }),
  ).not.toBeInTheDocument()
  expectNoTeachingControls()
})

it.each(['progress', 'record'])(
  'does not show lesson controls on the %s tab',
  async (view) => {
    show(`?lesson=week-1&view=${view}`)
    if (view === 'progress') {
      await screen.findByRole('heading', { name: 'Lesson progress' })
    } else {
      await screen.findByRole('button', { name: 'Edit student' })
    }
    expect(
      screen.queryByRole('combobox', { name: 'Change lesson' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText(/Week 1 · Not Maple Grove's current week/),
    ).not.toBeInTheDocument()
    expectNoTeachingControls()
  },
)

it('lists all eight lessons with neutral unreviewed progress and exact review links', async () => {
  show('?lesson=week-4&view=progress')
  const link = await screen.findByRole('link', { name: 'Open week 3 review' })
  expect(link).toHaveAttribute('href', '/students/avery?lesson=week-3')
  expect(
    screen.getAllByRole('link', { name: /Open week \d review/ }),
  ).toHaveLength(8)
  const week4 = screen
    .getAllByRole('listitem')
    .find((item) =>
      within(item).queryByRole('link', { name: 'Open week 4 review' }),
    )!
  expect(within(week4).getByText('Current week')).toBeInTheDocument()
  const week5 = screen
    .getAllByRole('listitem')
    .find((item) =>
      within(item).queryByRole('link', { name: 'Open week 5 review' }),
    )!
  expect(within(week5).getByText('Not checked')).toBeInTheDocument()
  expect(within(week5).getByText('Not yet assessed')).toBeInTheDocument()
})

it('shows a clean save bar before any review changes', async () => {
  show()
  expect(await screen.findByText('No changes')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Save review' })).toBeDisabled()
})

it('offers the next roster student for the same lesson after saving', async () => {
  show('?lesson=week-2')
  fireEvent.click(await screen.findByRole('radio', { name: 'Developing' }))
  fireEvent.click(screen.getByRole('button', { name: 'Save review' }))
  expect(
    await screen.findByRole('link', { name: 'Next student: Elijah Brooks' }),
  ).toHaveAttribute('href', '/students/elijah?lesson=week-2')
})

it('opens the next student with their own review when the page is reused', async () => {
  studentResponses.push(response(detail))
  const view = show('?lesson=week-1')
  fireEvent.click(await screen.findByRole('radio', { name: 'Developing' }))
  fireEvent.click(screen.getByRole('button', { name: 'Save review' }))
  await screen.findByText('Review saved.')
  studentResponses.push(
    response({
      ...detail,
      student: { ...student, id: 'elijah', name: 'Elijah Brooks' },
    }),
  )
  view.rerender(
    <UnsavedChangesProvider>
      <StudentReviewPage id="elijah" />
    </UnsavedChangesProvider>,
  )
  await screen.findByRole('heading', { name: 'Elijah Brooks' })
  expect(screen.getByRole('radio', { name: 'Developing' })).not.toBeChecked()
  expect(
    within(screen.getByRole('group', { name: / review$/ })).getByText(
      'Not yet assessed',
    ),
  ).toBeInTheDocument()
})

it('does not replace the next student with a late refresh of the previous student', async () => {
  let finishRefresh: (value: Response) => void = () => {}
  const pending = new Promise<Response>((resolve) => {
    finishRefresh = resolve
  })
  const originalFetch = jest.mocked(fetch).getMockImplementation()!
  let studentLoads = 0
  jest.mocked(fetch).mockImplementation((url, init) => {
    if (
      url === '/api/students/avery' &&
      !init?.method &&
      ++studentLoads === 2
    ) {
      return pending
    }
    if (url === '/api/students/elijah') {
      return Promise.resolve(
        response({
          ...detail,
          student: { ...student, id: 'elijah', name: 'Elijah Brooks' },
        }),
      )
    }
    return originalFetch(url, init)
  })
  const view = show()
  fireEvent.click(await screen.findByRole('radio', { name: 'Developing' }))
  fireEvent.click(screen.getByRole('button', { name: 'Save review' }))
  await screen.findByText('Review saved.')
  view.rerender(
    <UnsavedChangesProvider>
      <StudentReviewPage id="elijah" />
    </UnsavedChangesProvider>,
  )
  await screen.findByRole('heading', { name: 'Elijah Brooks' })
  await act(async () => {
    finishRefresh(response(detail))
    await pending
  })
  expect(
    screen.getByRole('heading', { name: 'Elijah Brooks' }),
  ).toBeInTheDocument()
})

it('guards tab changes and keeps the review draft on Stay', async () => {
  show()
  fireEvent.click(await screen.findByRole('radio', { name: 'Developing' }))
  await tab('Record')
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: 'Stay',
    }),
  )
  expect(screen.getByRole('radio', { name: 'Developing' })).toBeChecked()
  expect(screen.getByRole('tab', { name: 'Record' })).toHaveFocus()
  await tab('Record')
  await discard()
  await waitFor(() =>
    expect(mockReplace).toHaveBeenCalledWith(
      '/students/avery?lesson=week-1&view=record',
    ),
  )
  expect(
    await screen.findByRole('button', { name: 'Edit student' }),
  ).toBeInTheDocument()
})

it('returns focus to the attempted tab after a blocked keyboard tab change', async () => {
  show()
  fireEvent.click(await screen.findByRole('radio', { name: 'Developing' }))
  const review = screen.getByRole('tab', { name: 'Review' })
  review.focus()
  fireEvent.keyDown(review, { key: 'ArrowRight' })
  const dialog = await screen.findByRole('dialog', {
    name: 'Discard unsaved changes?',
  })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Stay' }))
  expect(screen.getByRole('tab', { name: 'Progress' })).toHaveFocus()
  expect(review).toHaveAttribute('aria-selected', 'true')
})

it('guards lesson changes and leaves the selection unchanged on Stay', async () => {
  show()
  fireEvent.click(await screen.findByRole('radio', { name: 'Developing' }))
  fireEvent.change(screen.getByLabelText('Change lesson'), {
    target: { value: 'week-2' },
  })
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: 'Stay',
    }),
  )
  expect(screen.getByLabelText('Change lesson')).toHaveValue('week-1')
  expect(screen.getByLabelText('Change lesson')).toHaveFocus()
  fireEvent.change(screen.getByLabelText('Change lesson'), {
    target: { value: 'week-2' },
  })
  await discard()
  await waitFor(() =>
    expect(mockReplace).toHaveBeenCalledWith('/students/avery?lesson=week-2'),
  )
})

it('clears the old review dirty flag when browser history opens a different lesson', async () => {
  show()
  fireEvent.click(await screen.findByRole('radio', { name: 'Developing' }))
  await act(async () => {
    window.history.replaceState(null, '', '/students/avery?lesson=week-2')
    window.dispatchEvent(new Event('test-route'))
  })
  expect(
    await screen.findByText("Week 2 · Not Maple Grove's current week"),
  ).toBeInTheDocument()
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  expect(event.defaultPrevented).toBe(false)
})

it('returns to the remembered roster or the student school', async () => {
  sessionStorage.setItem(
    't2e.students.returnTo',
    '/students?school=school-maple&status=not_checked',
  )
  const view = show()
  expect(
    await screen.findByRole('link', { name: 'Back to roster' }),
  ).toHaveAttribute('href', '/students?school=school-maple&status=not_checked')
  view.unmount()
  sessionStorage.clear()
  show()
  expect(
    await screen.findByRole('link', { name: 'Back to roster' }),
  ).toHaveAttribute('href', '/students?school=school-maple')
})

it('guards a Record draft when switching tabs and keeps it on Stay', async () => {
  show('?lesson=week-1&view=record')
  fireEvent.click(await screen.findByRole('button', { name: 'Edit student' }))
  const input = screen.getByLabelText('Student name')
  fireEvent.change(input, { target: { value: 'Maya Thompson' } })
  await tab('Review')
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: 'Stay',
    }),
  )
  expect(screen.getByLabelText('Student name')).toHaveValue('Maya Thompson')
  await tab('Review')
  await discard()
  await screen.findByRole('radio', { name: 'Developing' })
  await tab('Record')
  expect(
    await screen.findByRole('button', { name: 'Edit student' }),
  ).toBeInTheDocument()
})

it('saves a lesson review and displays refreshed attributed history', async () => {
  const review = {
    lessonId: 'week-1',
    deliverables: { 'week-1-live-preview': 'present' },
    understanding: 'developing',
  }
  studentResponses.push(
    response({
      ...detail,
      reviews: [review],
      audit: [
        {
          actorName: 'Sam Okafor',
          action: 'lesson.reviewed',
          createdAt: '2026-01-02T00:00:00Z',
          before: null,
          after: review,
        },
      ],
    }),
  )
  show()
  fireEvent.click(await screen.findByRole('radio', { name: 'Present' }))
  fireEvent.click(screen.getByRole('radio', { name: 'Developing' }))
  fireEvent.click(screen.getByRole('button', { name: 'Save review' }))
  expect(await screen.findByText('Review saved.')).toBeInTheDocument()
  const put = jest
    .mocked(fetch)
    .mock.calls.find(([, init]) => init?.method === 'PUT')
  expect(put?.[0]).toBe('/api/students/avery/reviews/week-1')
  expect(JSON.parse(String(put?.[1]?.body))).toEqual({
    deliverables: review.deliverables,
    understanding: review.understanding,
    nextStep: null,
    expected: null,
  })
  await tab('Progress')
  fireEvent.click(
    await screen.findByRole('button', { name: 'Recent changes (1)' }),
  )
  expect(screen.getByText(/Reviewed Week 1: Kickoff/)).toBeInTheDocument()
  expect(screen.getByText(/Sam Okafor/)).toBeInTheDocument()
  expect(screen.getByText(/Understanding: Developing/)).toBeInTheDocument()
})

it('shows the saved next step and reports a change to it in history, never the text', async () => {
  const saved = {
    lessonId: 'week-1',
    deliverables: { 'week-1-live-preview': 'present' },
    understanding: 'developing',
    nextStep: 'Add a footer.',
  }
  const { lessonId, ...baseline } = saved
  studentResponses = [response({ ...detail, reviews: [saved] })]
  studentResponses.push(
    response({
      ...detail,
      reviews: [{ ...saved, nextStep: 'Add a header.' }],
      audit: [
        {
          actorName: 'Sam Okafor',
          action: 'lesson.reviewed',
          createdAt: '2026-01-02T00:00:00Z',
          before: { lessonId, ...baseline, nextStep: undefined },
          after: {
            lessonId,
            deliverables: saved.deliverables,
            understanding: saved.understanding,
            nextStepChanged: true,
          },
        },
      ],
    }),
  )
  show()
  const field = await screen.findByRole('textbox', {
    name: 'Next step (optional)',
  })
  expect(field).toHaveValue('Add a footer.')
  fireEvent.change(field, { target: { value: 'Add a header.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save review' }))
  expect(await screen.findByText('Review saved.')).toBeInTheDocument()
  const put = jest
    .mocked(fetch)
    .mock.calls.find(([, init]) => init?.method === 'PUT')
  expect(JSON.parse(String(put?.[1]?.body))).toEqual({
    ...baseline,
    nextStep: 'Add a header.',
    expected: baseline,
  })
  await tab('Progress')
  fireEvent.click(
    await screen.findByRole('button', { name: 'Recent changes (1)' }),
  )
  const history = screen.getByText(/Next step updated/).closest('ol, ul')
  expect(history).toBeInTheDocument()
  expect(history).not.toHaveTextContent(/Add a/)
})

it('keeps a draft after a failed save', async () => {
  putResponses.push({ ok: false, status: 500 } as Response)
  show()
  fireEvent.click(await screen.findByRole('radio', { name: 'Needs support' }))
  fireEvent.click(screen.getByRole('button', { name: 'Save review' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'could not be saved',
  )
  expect(screen.getByRole('radio', { name: 'Needs support' })).toBeChecked()
  expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
})

it('preserves a stale review draft until explicitly loading the latest', async () => {
  putResponses.push({ ok: false, status: 409 } as Response)
  studentResponses.push(
    response({
      ...detail,
      reviews: [
        {
          lessonId: 'week-1',
          deliverables: { 'week-1-live-preview': 'present' },
          understanding: 'confident',
        },
      ],
    }),
  )
  show()
  fireEvent.click(await screen.findByRole('radio', { name: 'Needs support' }))
  fireEvent.click(screen.getByRole('button', { name: 'Save review' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'changed by another mentor',
  )
  expect(screen.getByRole('radio', { name: 'Needs support' })).toBeChecked()
  fireEvent.click(
    screen.getByRole('button', { name: 'Discard draft and load latest' }),
  )
  await waitFor(() =>
    expect(screen.getByRole('radio', { name: 'Confident' })).toBeChecked(),
  )
})

it('warns on the roster link and before unload', async () => {
  show()
  fireEvent.click(await screen.findByRole('radio', { name: 'Developing' }))
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  expect(event.defaultPrevented).toBe(true)
  fireEvent.click(screen.getByRole('link', { name: 'Back to roster' }))
  expect(await screen.findByRole('dialog')).toBeInTheDocument()
})

it('guards the Students breadcrumb when a review has unsaved changes', async () => {
  show()
  fireEvent.click(await screen.findByRole('radio', { name: 'Developing' }))
  const breadcrumb = within(
    screen.getByRole('navigation', { name: 'Student breadcrumb' }),
  ).getByRole('link', { name: 'Students' })
  expect(fireEvent.click(breadcrumb)).toBe(false)
  const dialog = await screen.findByRole('dialog', {
    name: 'Discard unsaved changes?',
  })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Stay' }))
  expect(screen.getByRole('radio', { name: 'Developing' })).toBeChecked()
  expect(mockPush).not.toHaveBeenCalled()
  fireEvent.click(breadcrumb)
  await discard()
  expect(mockPush).toHaveBeenCalledWith('/students?school=school-maple')
})

it('guards the lesson resource link while a review is dirty', async () => {
  show()
  fireEvent.click(await screen.findByRole('radio', { name: 'Developing' }))
  fireEvent.click(screen.getByRole('link', { name: 'View lesson' }))
  expect(await screen.findByRole('dialog')).toBeInTheDocument()
})

it('guards progress review links while a review draft is dirty', async () => {
  show()
  fireEvent.click(await screen.findByRole('radio', { name: 'Developing' }))
  // Simulate browser history opening Progress without unmounting the draft.
  await act(async () => {
    window.history.replaceState(
      null,
      '',
      '/students/avery?lesson=week-1&view=progress',
    )
    window.dispatchEvent(new Event('test-route'))
  })
  const link = screen.getByRole('link', { name: 'Open week 3 review' })
  expect(fireEvent.click(link)).toBe(false)
  const dialog = await screen.findByRole('dialog', {
    name: 'Discard unsaved changes?',
  })
  expect(mockPush).not.toHaveBeenCalled()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Stay' }))
  expect(mockPush).not.toHaveBeenCalled()
  expect(fireEvent.click(link)).toBe(false)
  await discard()
  expect(mockPush).toHaveBeenCalledWith('/students/avery?lesson=week-3')
})

it('shows the school in history and record as well as the header', async () => {
  studentResponses = [
    response({
      ...detail,
      audit: [
        {
          actorName: 'Jordan Rivera',
          action: 'student.created',
          createdAt: '2026-01-01T00:00:00Z',
          before: null,
          after: student,
        },
      ],
    }),
  ]
  show()
  await screen.findByRole('heading', { name: 'Avery Chen' })
  await tab('Progress')
  fireEvent.click(
    await screen.findByRole('button', { name: 'Recent changes (1)' }),
  )
  expect(screen.getByText(/School: Maple Grove/)).toBeInTheDocument()
  await tab('Record')
  expect(
    await screen.findByText('Maple Grove', { selector: 'dd' }),
  ).toBeInTheDocument()
})

it('uses the last saved student details as the baseline for the next edit', async () => {
  const first = { ...student, name: 'Maya Thompson' }
  const second = { ...first, mentorName: 'Sam Okafor' }
  studentResponses.push(
    response({ ...detail, student: first }),
    response({ ...detail, student: second }),
  )
  show('?lesson=week-1&view=record')
  fireEvent.click(await screen.findByRole('button', { name: 'Edit student' }))
  fireEvent.change(await screen.findByLabelText('Student name'), {
    target: { value: first.name },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Save student' }))
  await screen.findByText('Student details saved.')
  fireEvent.change(screen.getByLabelText('Assigned mentor'), {
    target: { value: second.mentorName },
  })
  expect(screen.queryByText('Student details saved.')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Save student' }))
  await screen.findByRole('heading', { name: first.name })
  await waitFor(() =>
    expect(
      jest
        .mocked(fetch)
        .mock.calls.filter(([, init]) => init?.method === 'PATCH'),
    ).toHaveLength(2),
  )
  const patches = jest
    .mocked(fetch)
    .mock.calls.filter(([, init]) => init?.method === 'PATCH')
  expect(JSON.parse(String(patches[0][1]?.body)).expected).toEqual({
    name: student.name,
    mentorName: student.mentorName,
    schoolId: student.schoolId,
  })
  expect(JSON.parse(String(patches[1][1]?.body)).expected).toEqual({
    name: first.name,
    mentorName: first.mentorName,
    schoolId: first.schoolId,
  })
})

it('edits student details and archives only after confirmation', async () => {
  const updated = { ...student, name: 'Maya Thompson' }
  studentResponses.push(response({ ...detail, student: updated }))
  show('?lesson=week-1&view=record')
  fireEvent.click(await screen.findByRole('button', { name: 'Edit student' }))
  fireEvent.change(await screen.findByLabelText('Student name'), {
    target: { value: 'Maya Thompson' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Save student' }))
  expect(
    await screen.findByRole('heading', { level: 1, name: 'Maya Thompson' }),
  ).toBeInTheDocument()
  await screen.findByText('Student details saved.')
  await waitFor(() => {
    const unloadAfterSave = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(unloadAfterSave)
    expect(unloadAfterSave.defaultPrevented).toBe(false)
  })
  fireEvent.click(screen.getByRole('button', { name: 'Archive student' }))
  const dialog = await screen.findByRole('dialog', {
    name: 'Archive Maya Thompson?',
  })
  expect(
    jest.mocked(fetch).mock.calls.some(([, init]) => init?.method === 'DELETE'),
  ).toBe(false)
  fireEvent.click(
    within(dialog).getByRole('button', { name: 'Archive student' }),
  )
  await waitFor(() =>
    expect(mockPush).toHaveBeenCalledWith('/students?school=school-maple'),
  )
  expect(
    jest
      .mocked(fetch)
      .mock.calls.some(
        ([url, init]) =>
          url === '/api/students/avery' && init?.method === 'DELETE',
      ),
  ).toBe(true)
})

it('preserves a stale student draft until the latest details are explicitly loaded', async () => {
  patchResponses.push({ ok: false, status: 409 } as Response)
  studentResponses.push({ ok: false, status: 500 } as Response)
  studentResponses.push(
    response({ ...detail, student: { ...student, name: 'Maya Thompson' } }),
  )
  show('?lesson=week-1&view=record')
  fireEvent.click(await screen.findByRole('button', { name: 'Edit student' }))
  fireEvent.change(await screen.findByLabelText('Assigned mentor'), {
    target: { value: 'Sam Okafor' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Save student' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('changed')
  expect(screen.getByLabelText('Assigned mentor')).toHaveValue('Sam Okafor')
  fireEvent.click(
    screen.getByRole('button', {
      name: 'Discard student draft and load latest',
    }),
  )
  await waitFor(() =>
    expect(screen.getByRole('alert')).toHaveTextContent('could not be loaded'),
  )
  expect(screen.getByLabelText('Assigned mentor')).toHaveValue('Sam Okafor')
  fireEvent.click(
    screen.getByRole('button', {
      name: 'Discard student draft and load latest',
    }),
  )
  await waitFor(() =>
    expect(screen.getByLabelText('Student name')).toHaveValue('Maya Thompson'),
  )
})

it('prevents editing the student draft while loading the latest details', async () => {
  let finishReload: (value: Response) => void = () => {}
  const pendingReload = new Promise<Response>((resolve) => {
    finishReload = resolve
  })
  patchResponses.push({ ok: false, status: 409 } as Response)
  const existing = jest.mocked(fetch).getMockImplementation()!
  let reload = false
  jest.mocked(fetch).mockImplementation((url, init) => {
    if (reload && url === '/api/students/avery' && !init?.method) {
      return pendingReload
    }
    return existing(url, init)
  })
  show('?lesson=week-1&view=record')
  fireEvent.click(await screen.findByRole('button', { name: 'Edit student' }))
  await screen.findByLabelText('Student name')
  fireEvent.click(screen.getByRole('button', { name: 'Save student' }))
  await screen.findByRole('alert')
  reload = true
  fireEvent.click(
    screen.getByRole('button', {
      name: 'Discard student draft and load latest',
    }),
  )
  expect(screen.getByLabelText('Student name')).toBeDisabled()
  expect(screen.getByLabelText('Assigned mentor')).toBeDisabled()
  await act(async () => {
    finishReload(response(detail))
    await pendingReload
  })
  await waitFor(() =>
    expect(screen.getByLabelText('Student name')).toBeEnabled(),
  )
})
