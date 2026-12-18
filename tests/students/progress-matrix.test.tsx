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

let search = 'school=school-maple&view=progress'
const replace = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
  usePathname: () => '/students',
  useSearchParams: () => new URLSearchParams(search),
}))
const progress = {
  school: sampleSchoolRows.schools[0],
  students: [
    {
      id: 'avery',
      name: 'Avery Chen',
      statuses: { 'week-4': 'not_yet_complete' },
    },
  ],
}
const ok = (value: unknown) =>
  ({ ok: true, json: async () => value }) as Response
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
  search = 'school=school-maple&view=progress'
  replace.mockReset()
  localStorage.clear()
  sessionStorage.clear()
})
afterEach(() => jest.restoreAllMocks())
const renderList = () => render(<StudentList />)

it('labels every cell with the student, week and status and links to that review', async () => {
  fetchRoster.mockImplementation(async (url) =>
    ok(
      String(url).includes('/progress')
        ? progress
        : {
            schools: sampleSchoolRows.schools,
            students: buildRoster(sampleSchoolRows),
          },
    ),
  )
  renderList()
  expect(
    await screen.findByRole('link', {
      name: 'Avery Chen, week 4, not yet complete',
    }),
  ).toHaveAttribute('href', '/students/avery?lesson=week-4')
  expectNoTeachingControls()
})

it('uses explicit week headings and a legend in a focusable scroll region', async () => {
  fetchRoster.mockImplementation(async (url) =>
    ok(
      String(url).includes('/progress')
        ? progress
        : {
            schools: sampleSchoolRows.schools,
            students: buildRoster(sampleSchoolRows),
          },
    ),
  )
  renderList()
  const region = await screen.findByRole('region', { name: 'Progress by week' })
  expect(region).toHaveAttribute('tabindex', '0')
  for (let week = 1; week <= 4; week++) {
    expect(
      within(region).getByRole('columnheader', { name: `Week ${week}` }),
    ).toBeInTheDocument()
  }
  const legend = screen.getByRole('list', { name: 'Legend' })
  for (const label of ['Complete', 'Not yet complete', 'Not checked']) {
    expect(within(legend).getByText(label)).toBeInTheDocument()
  }
})

it('asks for a school when All schools is selected without fetching progress', async () => {
  search = 'school=all&view=progress'
  const fetcher = fetchRoster.mockResolvedValue(
    ok({ schools: sampleSchoolRows.schools, students: [] }),
  )
  renderList()
  expect(
    await screen.findByText('Choose a school to see progress by week.'),
  ).toBeInTheDocument()
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Add student' })).toBeEnabled(),
  )
  expect(
    fetcher.mock.calls.some(([url]) => String(url).includes('/progress')),
  ).toBe(false)
})

it('switches views through the link and hides unrelated filters', async () => {
  fetchRoster.mockImplementation(async (url) =>
    ok(
      String(url).includes('/progress')
        ? progress
        : {
            schools: sampleSchoolRows.schools,
            students: buildRoster(sampleSchoolRows),
          },
    ),
  )
  renderList()
  await screen.findByRole('link', {
    name: 'Avery Chen, week 4, not yet complete',
  })
  expect(screen.getByRole('tab', { name: 'Progress by week' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  expect(screen.queryByLabelText('Mentor')).not.toBeInTheDocument()
  expect(screen.queryByLabelText('Status')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('tab', { name: 'Current week' }))
  expect(replace).toHaveBeenCalledWith('/students?school=school-maple', {
    scroll: false,
  })
})

it('ignores a late progress response after the school changes', async () => {
  let finish: (value: Response) => void = () => {}
  fetchRoster.mockImplementation((url) => {
    if (String(url).includes('/school-maple/progress')) {
      return new Promise((resolve) => {
        finish = resolve
      })
    }
    if (String(url).includes('/progress')) {
      return Promise.resolve(
        ok({
          school: {
            id: 'school-lake',
            name: 'Lakeside',
            currentLessonId: 'week-4',
          },
          students: [],
        }),
      )
    }
    return Promise.resolve(
      ok({ schools: sampleSchoolRows.schools, students: [] }),
    )
  })
  const view = renderList()
  await waitFor(() =>
    expect(fetchRoster).toHaveBeenCalledWith(
      '/api/schools/school-maple/progress',
      expect.anything(),
    ),
  )
  search = 'school=school-lake&view=progress'
  view.rerender(<StudentList />)
  await screen.findByText(/No students at Lakeside/)
  await act(async () => finish(ok(progress)))
  expect(
    screen.queryByRole('link', { name: /Avery Chen, week/ }),
  ).not.toBeInTheDocument()
})

it('refreshes progress after adding a student', async () => {
  let added = false
  fetchRoster.mockImplementation(async (url, init) => {
    if (init?.method === 'POST') {
      added = true
      return ok({
        id: 'maya',
        name: 'Maya Thompson',
        mentorName: 'Jordan Rivera',
        schoolId: 'school-maple',
      })
    }
    if (String(url).includes('/progress')) {
      return ok({
        ...progress,
        students: added
          ? [
              ...progress.students,
              { id: 'maya', name: 'Maya Thompson', statuses: {} },
            ]
          : progress.students,
      })
    }
    return ok({
      schools: sampleSchoolRows.schools,
      students: buildRoster(sampleSchoolRows),
    })
  })
  renderList()
  await screen.findByRole('link', {
    name: 'Avery Chen, week 4, not yet complete',
  })
  fireEvent.click(screen.getByRole('button', { name: 'Add student' }))
  const dialog = await screen.findByRole('dialog')
  fireEvent.change(within(dialog).getByLabelText('Student name'), {
    target: { value: 'Maya Thompson' },
  })
  fireEvent.change(within(dialog).getByLabelText('Assigned mentor'), {
    target: { value: 'Jordan Rivera' },
  })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save student' }))
  expect(
    await screen.findByRole('link', {
      name: 'Maya Thompson, week 4, not checked',
    }),
  ).toBeInTheDocument()
})
