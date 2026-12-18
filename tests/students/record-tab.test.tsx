import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { UnsavedChangesProvider } from '@/components/UnsavedChanges'
import { StudentReviewPage } from '@/features/students/review/StudentReviewPage'

const push = jest.fn()
const router = { push, replace: jest.fn() }
jest.mock('next/navigation', () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams('lesson=week-1&view=record'),
}))
const student = {
  id: 'avery',
  name: 'Avery Chen',
  mentorName: 'Jordan Rivera',
  schoolId: 'school-maple',
}
const ok = (value: unknown) =>
  ({ ok: true, json: async () => value }) as Response
beforeEach(() => {
  sessionStorage.clear()
  push.mockClear()
  jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
    if (url === '/api/schools') {
      return ok([
        { id: 'school-maple', name: 'Maple Grove', currentLessonId: 'week-1' },
        { id: 'school-lake', name: 'Lakeside', currentLessonId: 'week-1' },
      ])
    }
    if (String(url).startsWith('/api/roster')) return ok({ students: [] })
    return ok({ student, reviews: [], audit: [] })
  })
})
afterEach(() => jest.restoreAllMocks())
function show() {
  return render(
    <UnsavedChangesProvider>
      <StudentReviewPage id="avery" />
    </UnsavedChangesProvider>,
  )
}
async function edit() {
  fireEvent.click(await screen.findByRole('button', { name: 'Edit student' }))
}
it('shows read-only details until Edit student is chosen', async () => {
  show()
  expect(
    await screen.findByText('Assigned mentor', { selector: 'dt' }),
  ).toBeInTheDocument()
  expect(
    screen.getByText('Student name', { selector: 'dt' }),
  ).toBeInTheDocument()
  expect(screen.getByText('School', { selector: 'dt' })).toBeInTheDocument()
  expect(
    screen.queryByRole('textbox', { name: 'Student name' }),
  ).not.toBeInTheDocument()
  await edit()
  expect(screen.getByRole('textbox', { name: 'Student name' })).toHaveValue(
    'Avery Chen',
  )
})
it('confirms before moving a student to another school', async () => {
  show()
  await edit()
  fireEvent.change(screen.getByLabelText('School'), {
    target: { value: 'school-lake' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Save student' }))
  const dialog = await screen.findByRole('dialog', {
    name: 'Move Avery Chen to Lakeside?',
  })
  expect(
    within(dialog).getByText('Their saved reviews stay with them.'),
  ).toBeInTheDocument()
  expect(
    jest.mocked(fetch).mock.calls.some(([, init]) => init?.method === 'PATCH'),
  ).toBe(false)
  fireEvent.click(within(dialog).getByRole('button', { name: 'Move student' }))
  await waitFor(() =>
    expect(
      jest
        .mocked(fetch)
        .mock.calls.some(([, init]) => init?.method === 'PATCH'),
    ).toBe(true),
  )
})
it('guards navigation and beforeunload while the edit form has unsaved changes', async () => {
  show()
  await edit()
  fireEvent.change(screen.getByLabelText('Assigned mentor'), {
    target: { value: 'Sam Okafor' },
  })
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  expect(event.defaultPrevented).toBe(true)
  fireEvent.click(
    within(
      screen.getByRole('navigation', { name: 'Student breadcrumb' }),
    ).getByRole('link', { name: 'Students' }),
  )
  expect(
    await screen.findByRole('dialog', { name: 'Discard unsaved changes?' }),
  ).toBeInTheDocument()
})
it('asks before archiving while a student edit is unsaved', async () => {
  show()
  await edit()
  fireEvent.change(screen.getByLabelText('Assigned mentor'), {
    target: { value: 'Sam Okafor' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Archive student' }))
  const dialog = await screen.findByRole('dialog', {
    name: 'Discard unsaved changes?',
  })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Stay' }))
  expect(screen.getByRole('button', { name: 'Archive student' })).toHaveFocus()
  expect(screen.getByLabelText('Assigned mentor')).toHaveValue('Sam Okafor')
  expect(
    jest.mocked(fetch).mock.calls.some(([, init]) => init?.method === 'DELETE'),
  ).toBe(false)
})
it('keeps the draft and sends no patch when a school move is cancelled', async () => {
  show()
  await edit()
  fireEvent.change(screen.getByLabelText('School'), {
    target: { value: 'school-lake' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Save student' }))
  const dialog = await screen.findByRole('dialog', {
    name: 'Move Avery Chen to Lakeside?',
  })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Save student' })).toBeEnabled(),
  )
  expect(screen.getByRole('button', { name: 'Save student' })).toHaveFocus()
  expect(screen.getByLabelText('School')).toHaveValue('school-lake')
  expect(
    jest.mocked(fetch).mock.calls.some(([, init]) => init?.method === 'PATCH'),
  ).toBe(false)
})
it('archives only after confirmation and returns to the roster with a flash', async () => {
  show()
  fireEvent.click(
    await screen.findByRole('button', { name: 'Archive student' }),
  )
  const dialog = await screen.findByRole('dialog', {
    name: 'Archive Avery Chen?',
  })
  expect(
    within(dialog).getByText(
      'They will be removed from the active roster. Their history is kept.',
    ),
  ).toBeInTheDocument()
  await waitFor(() =>
    expect(
      within(dialog).getByRole('button', { name: 'Cancel' }),
    ).toHaveFocus(),
  )
  expect(
    jest.mocked(fetch).mock.calls.some(([, init]) => init?.method === 'DELETE'),
  ).toBe(false)
  fireEvent.click(
    within(dialog).getByRole('button', { name: 'Archive student' }),
  )
  await waitFor(() =>
    expect(push).toHaveBeenCalledWith('/students?school=school-maple'),
  )
  expect(sessionStorage.getItem('t2e.students.flash')).toBe(
    'Avery Chen was archived.',
  )
})

it('uses the saved name and school to archive after refresh fails', async () => {
  let studentLoads = 0
  jest.mocked(fetch).mockImplementation(async (url, init) => {
    if (url === '/api/schools') {
      return ok([
        { id: 'school-maple', name: 'Maple Grove', currentLessonId: 'week-1' },
        { id: 'school-lake', name: 'Lakeside', currentLessonId: 'week-1' },
      ])
    }
    if (String(url).startsWith('/api/roster')) return ok({ students: [] })
    if (init?.method === 'PATCH' || init?.method === 'DELETE') return ok({})
    studentLoads += 1
    return studentLoads === 1
      ? ok({ student, reviews: [], audit: [] })
      : ({ ok: false, status: 500 } as Response)
  })
  show()
  await edit()
  fireEvent.change(screen.getByLabelText('Student name'), {
    target: { value: 'Maya Thompson' },
  })
  fireEvent.change(screen.getByLabelText('School'), {
    target: { value: 'school-lake' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Save student' }))
  const move = await screen.findByRole('dialog', {
    name: 'Move Avery Chen to Lakeside?',
  })
  fireEvent.click(within(move).getByRole('button', { name: 'Move student' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'The student was saved, but history could not be refreshed.',
  )
  await screen.findByText('Student details saved.')
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(
    screen.getByText('Maya Thompson', { selector: 'dd' }),
  ).toBeInTheDocument()
  expect(screen.getByText('Lakeside', { selector: 'dd' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Archive student' }))
  const archive = await screen.findByRole('dialog', {
    name: 'Archive Maya Thompson?',
  })
  fireEvent.click(
    within(archive).getByRole('button', { name: 'Archive student' }),
  )
  await waitFor(() =>
    expect(push).toHaveBeenCalledWith('/students?school=school-lake'),
  )
  expect(sessionStorage.getItem('t2e.students.flash')).toBe(
    'Maya Thompson was archived.',
  )
})
it('cancels archiving without sending anything', async () => {
  show()
  const trigger = await screen.findByRole('button', { name: 'Archive student' })
  fireEvent.click(trigger)
  const dialog = await screen.findByRole('dialog', {
    name: 'Archive Avery Chen?',
  })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  expect(trigger).toHaveFocus()
  expect(
    jest.mocked(fetch).mock.calls.some(([, init]) => init?.method === 'DELETE'),
  ).toBe(false)
})
it('keeps the dialog open with an error when archiving fails', async () => {
  jest.mocked(fetch).mockImplementation(async (url, init) =>
    init?.method === 'DELETE'
      ? ({ ok: false } as Response)
      : url === '/api/schools'
        ? ok([
            {
              id: 'school-maple',
              name: 'Maple Grove',
              currentLessonId: 'week-1',
            },
            { id: 'school-lake', name: 'Lakeside', currentLessonId: 'week-1' },
          ])
        : String(url).startsWith('/api/roster')
          ? ok({ students: [] })
          : ok({ student, reviews: [], audit: [] }),
  )
  show()
  fireEvent.click(
    await screen.findByRole('button', { name: 'Archive student' }),
  )
  const dialog = await screen.findByRole('dialog', {
    name: 'Archive Avery Chen?',
  })
  fireEvent.click(
    within(dialog).getByRole('button', { name: 'Archive student' }),
  )
  expect(await within(dialog).findByRole('alert')).toHaveTextContent(
    'Unable to archive this student.',
  )
})
