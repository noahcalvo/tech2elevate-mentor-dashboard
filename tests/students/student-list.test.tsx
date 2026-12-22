import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { StudentList } from '@/features/students/StudentList'
import { buildRoster } from '@/features/students/roster'
import { sampleSchoolRows } from '../fixtures/sampleSchool'
import { expectNoTeachingControls } from '../helpers/noTeachingControls'

let search = 'school=school-maple'
const replace = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
  usePathname: () => '/students',
  useSearchParams: () => new URLSearchParams(search),
}))
const ok = (value: unknown) =>
  ({ ok: true, json: async () => value }) as Response
const roster = {
  schools: sampleSchoolRows.schools,
  students: buildRoster(sampleSchoolRows),
}
const renderList = () => render(<StudentList />)
const fetchRoster = jest.fn<
  ReturnType<typeof fetch>,
  Parameters<typeof fetch>
>()
const schools = [
  ...sampleSchoolRows.schools,
  { id: 'school-lake', name: 'Lakeside', currentLessonId: 'week-2' },
  { id: 'test-school', name: 'Test school', currentLessonId: 'week-4' },
]
beforeEach(() => {
  fetchRoster.mockReset()
  jest
    .spyOn(global, 'fetch')
    .mockImplementation((url, init) =>
      String(url) === '/api/schools'
        ? Promise.resolve(ok(schools))
        : fetchRoster(url, init),
    )
  search = 'school=school-maple'
  replace.mockReset()
  localStorage.clear()
  sessionStorage.clear()
})
afterEach(() => jest.restoreAllMocks())

it('announces a student archived on the record page once', async () => {
  sessionStorage.setItem('t2e.students.flash', 'Avery Chen was archived.')
  fetchRoster.mockResolvedValue(ok(roster))
  const view = renderList()
  expect(await screen.findByRole('status')).toHaveTextContent(
    'Avery Chen was archived.',
  )
  expect(sessionStorage.getItem('t2e.students.flash')).toBeNull()
  view.unmount()
  renderList()
  await screen.findByText('Avery Chen')
  expect(screen.queryByText('Avery Chen was archived.')).not.toBeInTheDocument()
})

it('shows current-week work and understanding with one Review action', async () => {
  fetchRoster.mockResolvedValue(ok(roster))
  renderList()
  const row = await screen.findByRole('row', { name: /Avery Chen/ })
  expect(within(row).getByText('1 of 3')).toBeInTheDocument()
  expect(within(row).getByText('Not yet complete')).toBeInTheDocument()
  expect(within(row).getByText('Developing')).toBeInTheDocument()
  expect(
    within(row).getByRole('link', { name: 'Review Avery Chen, week 4' }),
  ).toHaveAttribute('href', '/students/avery?lesson=week-4')
  expect(within(row).getAllByRole('link')).toHaveLength(1)
  expectNoTeachingControls()
})

it('shows Not yet assessed when a student has no review', async () => {
  fetchRoster.mockResolvedValue(ok(roster))
  renderList()
  const row = await screen.findByRole('row', { name: /Maya Thompson/ })
  expect(within(row).getByText('Not yet assessed')).toBeInTheDocument()
  expect(screen.queryByText('Not reviewed')).not.toBeInTheDocument()
})

it('keeps filters in the URL and applies work status', async () => {
  search = 'school=school-maple&status=not_checked&mentor=Jordan+Rivera'
  fetchRoster.mockResolvedValue(ok(roster))
  renderList()
  await screen.findByText('Maya Thompson')
  fireEvent.change(screen.getByLabelText('Search students or mentors'), {
    target: { value: 'avery' },
  })
  expect(replace).toHaveBeenCalledWith(
    '/students?school=school-maple&status=not_checked&mentor=Jordan+Rivera&q=avery',
    { scroll: false },
  )
})

it('shows four not checked students and school and week columns only for all schools', async () => {
  search = 'school=all&status=not_checked'
  fetchRoster.mockResolvedValue(ok(roster))
  const view = renderList()
  await screen.findByText('Maya Thompson')
  expect(screen.getAllByRole('rowheader')).toHaveLength(4)
  expect(
    screen.getByRole('columnheader', { name: 'School' }),
  ).toBeInTheDocument()
  expect(screen.getByRole('columnheader', { name: 'Week' })).toBeInTheDocument()
  expect(
    within(screen.getByRole('row', { name: /Maya Thompson/ })).getByRole(
      'cell',
      { name: 'Week 4' },
    ),
  ).toBeInTheDocument()
  search = 'school=school-maple'
  view.rerender(<StudentList />)
  await screen.findByText('Avery Chen')
  expect(
    screen.queryByRole('columnheader', { name: 'School' }),
  ).not.toBeInTheDocument()
  expect(
    screen.queryByRole('columnheader', { name: 'Week' }),
  ).not.toBeInTheDocument()
  expect(
    within(screen.getByRole('row', { name: /Avery Chen/ })).queryByRole(
      'cell',
      { name: 'Week 4' },
    ),
  ).not.toBeInTheDocument()
})

it('keeps the typed search draft while navigation is pending and syncs external URL changes', async () => {
  fetchRoster.mockResolvedValue(ok(roster))
  const view = renderList()
  await screen.findByText('Avery Chen')
  const input = screen.getByLabelText('Search students or mentors')
  fireEvent.change(input, { target: { value: 'av' } })
  fireEvent.change(input, {
    target: { value: `${(input as HTMLInputElement).value}ery` },
  })
  expect(input).toHaveValue('avery')
  expect(replace).toHaveBeenLastCalledWith(
    '/students?school=school-maple&q=avery',
    { scroll: false },
  )
  search = 'school=school-maple&q=av'
  view.rerender(<StudentList />)
  expect(input).toHaveValue('avery')
  search = 'school=school-maple&q=avery'
  view.rerender(<StudentList />)
  search = 'school=school-maple&q=maya'
  view.rerender(<StudentList />)
  expect(input).toHaveValue('maya')
  search = 'school=school-maple'
  view.rerender(<StudentList />)
  expect(input).toHaveValue('')
})

it('keeps a cleared draft through a late search navigation', async () => {
  search = 'school=school-maple&q=maya'
  fetchRoster.mockResolvedValue(ok(roster))
  const view = renderList()
  await screen.findByText('Maya Thompson')
  const input = screen.getByLabelText('Search students or mentors')
  fireEvent.change(input, { target: { value: 'avery' } })
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
  expect(input).toHaveValue('')
  search = 'school=school-maple&q=avery'
  view.rerender(<StudentList />)
  expect(input).toHaveValue('')
  search = 'school=school-maple'
  view.rerender(<StudentList />)
  expect(input).toHaveValue('')
})

it('treats browser history navigation as external even if the query was pending', async () => {
  fetchRoster.mockResolvedValue(ok(roster))
  const view = renderList()
  await screen.findByText('Avery Chen')
  const input = screen.getByLabelText('Search students or mentors')
  fireEvent.change(input, { target: { value: 'av' } })
  fireEvent.change(input, { target: { value: 'avery' } })
  fireEvent.popState(window)
  search = 'school=school-maple&q=av'
  view.rerender(<StudentList />)
  expect(input).toHaveValue('av')
})

it('preserves the pending search when another filter changes', async () => {
  fetchRoster.mockResolvedValue(ok(roster))
  renderList()
  await screen.findByText('Avery Chen')
  fireEvent.change(screen.getByLabelText('Search students or mentors'), {
    target: { value: 'avery' },
  })
  fireEvent.change(screen.getByLabelText('Mentor'), {
    target: { value: 'Jordan Rivera' },
  })
  expect(replace).toHaveBeenLastCalledWith(
    '/students?school=school-maple&q=avery&mentor=Jordan+Rivera',
    { scroll: false },
  )
})

it('shows a selected historical lesson and returns to the current week', async () => {
  search = 'school=school-maple&lesson=week-3&q=avery'
  fetchRoster.mockResolvedValue(
    ok({
      schools: roster.schools,
      students: buildRoster(sampleSchoolRows, 'week-3'),
    }),
  )
  renderList()
  expect(
    await screen.findByText(
      /Week 3 · Style the Page and Add a Cart Section · Not the current week/,
    ),
  ).toBeInTheDocument()
  expect(
    screen.getByRole('link', { name: 'Back to current week' }),
  ).toHaveAttribute('href', '/students?school=school-maple&q=avery')
  expect(sessionStorage.getItem('t2e.students.returnTo')).toBe(
    '/students?school=school-maple&lesson=week-3&q=avery',
  )
})

it('clears filters but keeps school', async () => {
  search = 'school=school-maple&q=nobody&status=not_checked'
  fetchRoster.mockResolvedValue(ok(roster))
  renderList()
  expect(
    await screen.findByText('No students match your filters.'),
  ).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
  expect(replace).toHaveBeenCalledWith('/students?school=school-maple', {
    scroll: false,
  })
})

it('distinguishes no students and load errors and retries without losing the query', async () => {
  const fetcher = fetchRoster
    .mockResolvedValueOnce(ok({ ...roster, students: [] }))
    .mockResolvedValueOnce({ ok: false } as Response)
    .mockResolvedValue(ok(roster))
  const view = renderList()
  expect(
    await screen.findByText('No students at Maple Grove yet'),
  ).toBeInTheDocument()
  view.unmount()
  search = 'school=school-maple&q=avery'
  renderList()
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Unable to load students. Check the connection and try again.',
  )
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByText('Avery Chen')).toBeInTheDocument()
  expect(screen.getByLabelText('Search students or mentors')).toHaveValue(
    'avery',
  )
  expect(fetcher).toHaveBeenCalled()
})

it('preselects school and reports a newly added student hidden by filters', async () => {
  search = 'school=school-maple&q=maya'
  const student = {
    id: 'avery-new',
    name: 'Avery Chen',
    mentorName: 'Jordan Rivera',
    schoolId: 'school-maple',
  }
  fetchRoster.mockImplementation(async (_url, init) =>
    init?.method === 'POST' ? ok(student) : ok(roster),
  )
  renderList()
  await screen.findByText('Maya Thompson')
  fireEvent.click(screen.getByRole('button', { name: 'Add student' }))
  const dialog = await screen.findByRole('dialog')
  expect(within(dialog).getByLabelText('School')).toHaveValue('school-maple')
  fireEvent.change(within(dialog).getByLabelText('Student name'), {
    target: { value: 'Avery Chen' },
  })
  fireEvent.change(within(dialog).getByLabelText('Assigned mentor'), {
    target: { value: 'Jordan Rivera' },
  })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save student' }))
  expect(
    await screen.findByText(
      'Avery Chen was added. They are hidden by the current filters.',
    ),
  ).toBeInTheDocument()
  expect(
    screen.getByRole('link', { name: 'Review Avery Chen' }),
  ).toHaveAttribute('href', '/students/avery-new?lesson=week-4')
  expect(screen.getByLabelText('Search students or mentors')).toHaveValue(
    'maya',
  )
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
  expect(
    screen.queryByText(/They are hidden by the current filters/),
  ).not.toBeInTheDocument()
})

it('clears the add confirmation when the school changes', async () => {
  search = 'school=school-maple&q=maya'
  fetchRoster.mockImplementation(async (_url, init) =>
    init?.method === 'POST'
      ? ok({
          id: 'avery-new',
          name: 'Avery Chen',
          mentorName: 'Jordan Rivera',
          schoolId: 'school-maple',
        })
      : ok(roster),
  )
  renderList()
  await screen.findByText('Maya Thompson')
  fireEvent.click(screen.getByRole('button', { name: 'Add student' }))
  const dialog = await screen.findByRole('dialog')
  fireEvent.change(within(dialog).getByLabelText('Student name'), {
    target: { value: 'Avery Chen' },
  })
  fireEvent.change(within(dialog).getByLabelText('Assigned mentor'), {
    target: { value: 'Jordan Rivera' },
  })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save student' }))
  await screen.findByText(
    'Avery Chen was added. They are hidden by the current filters.',
  )
  fireEvent.change(screen.getByLabelText('School'), {
    target: { value: 'all' },
  })
  expect(
    screen.queryByText(/They are hidden by the current filters/),
  ).not.toBeInTheDocument()
  await screen.findByText('Maya Thompson')
})

it.each([
  ['school-maple', 'No students at Maple Grove yet'],
  ['all', 'No students yet'],
])(
  'offers an add action in the empty state for %s',
  async (school, message) => {
    search = `school=${school}`
    fetchRoster.mockResolvedValue(ok({ ...roster, students: [] }))
    renderList()
    expect(await screen.findByText(message)).toBeInTheDocument()
    const buttons = screen.getAllByRole('button', { name: 'Add student' })
    expect(buttons).toHaveLength(2)
    fireEvent.click(buttons[1])
    expect(
      await screen.findByRole('dialog', { name: 'Add student' }),
    ).toBeInTheDocument()
  },
)

it('ignores a late response from the previous school', async () => {
  let finish: (value: Response) => void = () => {}
  fetchRoster.mockImplementation((url) =>
    String(url).includes('school=school-maple')
      ? new Promise((resolve) => {
          finish = resolve
        })
      : Promise.resolve(ok({ schools: roster.schools, students: [] })),
  )
  const view = renderList()
  await waitFor(() =>
    expect(fetchRoster).toHaveBeenCalledWith(
      '/api/roster?school=school-maple',
      expect.anything(),
    ),
  )
  search = 'school=school-lake'
  view.rerender(<StudentList />)
  expect(
    await screen.findByText('No students at Lakeside yet'),
  ).toBeInTheDocument()
  await act(async () => finish(ok(roster)))
  expect(screen.queryByText('Avery Chen')).not.toBeInTheDocument()
})

it('waits for school information before allowing a student to be added', async () => {
  let finish: (value: Response) => void = () => {}
  fetchRoster.mockReturnValue(
    new Promise((resolve) => {
      finish = resolve
    }),
  )
  renderList()
  expect(screen.getByRole('button', { name: 'Add student' })).toBeDisabled()
  await act(async () => finish(ok(roster)))
  expect(screen.getByRole('button', { name: 'Add student' })).toBeEnabled()
})

it('keeps the add dialog open during a failed save', async () => {
  let finish: (value: Response) => void = () => {}
  fetchRoster.mockImplementation(async (_url, init) =>
    init?.method === 'POST'
      ? new Promise((resolve) => {
          finish = resolve
        })
      : ok(roster),
  )
  renderList()
  await screen.findByText('Avery Chen')
  fireEvent.click(screen.getByRole('button', { name: 'Add student' }))
  const dialog = await screen.findByRole('dialog')
  fireEvent.change(within(dialog).getByLabelText('Student name'), {
    target: { value: 'Avery Chen' },
  })
  fireEvent.change(within(dialog).getByLabelText('Assigned mentor'), {
    target: { value: 'Jordan Rivera' },
  })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save student' }))
  fireEvent(dialog, new Event('cancel', { cancelable: true }))
  expect(screen.getByRole('dialog')).toBeInTheDocument()
  await act(async () => finish({ ok: false } as Response))
  expect(await within(dialog).findByRole('alert')).toHaveTextContent(
    'could not be saved',
  )
  expect(within(dialog).getByLabelText('Student name')).toHaveValue(
    'Avery Chen',
  )
})
