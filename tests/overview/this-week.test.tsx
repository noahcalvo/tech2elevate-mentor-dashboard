import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import '@testing-library/jest-dom'
import HomePage from '../../src/app/(workspace)/page'
import { buildRoster } from '../../src/features/students/roster'
import { lessons } from '../../src/features/curriculum/lessons'
import { sampleSchoolRows } from '../fixtures/sampleSchool'
import { expectNoTeachingControls } from '../helpers/noTeachingControls'

let mockSearch = ''
const mockReplace = jest.fn()
const mockRouter = { replace: mockReplace }
jest.mock('next/navigation', () => ({
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(mockSearch),
  useRouter: () => mockRouter,
}))

const response = (value: unknown, status = 200) =>
  ({ ok: status < 400, status, json: async () => value }) as Response
const roster = {
  schools: sampleSchoolRows.schools,
  students: buildRoster(sampleSchoolRows),
}
const renderPage = () => render(<HomePage />)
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
        ? Promise.resolve(response(schools))
        : fetchRoster(url, init),
    )
  mockSearch = ''
  mockReplace.mockClear()
  window.localStorage.clear()
})
afterEach(() => jest.restoreAllMocks())

it.each(['', 'school=nowhere'])(
  'asks for a school without fetching a roster when no valid school is chosen (%s)',
  async (search) => {
    mockSearch = search
    if (search)
      window.localStorage.setItem('t2e.overview.school', 'stale-school')
    renderPage()
    expect(await screen.findByLabelText('School')).toHaveDisplayValue(
      'Choose a school',
    )
    expect(
      screen.getByText(
        "Choose a school to see this week's lesson and students.",
      ),
    ).toBeInTheDocument()
    expect(fetchRoster).not.toHaveBeenCalled()
    if (search)
      expect(window.localStorage.getItem('t2e.overview.school')).toBeNull()
  },
)

it('uses the remembered school and puts it in the link', async () => {
  window.localStorage.setItem('t2e.overview.school', 'school-maple')
  const fetchMock = fetchRoster.mockResolvedValue(response(roster))
  renderPage()
  await screen.findByRole('region', { name: 'Students at Maple Grove' })
  expect(fetchMock).toHaveBeenCalledWith(
    '/api/roster?school=school-maple',
    expect.anything(),
  )
  expect(mockReplace).toHaveBeenCalledWith('/?school=school-maple', {
    scroll: false,
  })
})

it('shows the brief, every student and class counts for the Maple Grove week 4 fixture', async () => {
  mockSearch = 'school=school-maple'
  fetchRoster.mockResolvedValue(response(roster))
  renderPage()
  const students = await screen.findByRole('region', {
    name: 'Students at Maple Grove',
  })
  expect(
    screen.getByRole('heading', { level: 1, name: 'Overview' }),
  ).toBeInTheDocument()
  const activeWeek = screen.getByRole('region', {
    name: 'Generate Product Cards with JavaScript',
  })
  expect(within(activeWeek).getByText('Currently teaching')).toBeInTheDocument()
  expect(within(activeWeek).getByText('Week 4 of 8')).toBeInTheDocument()
  expect(
    screen.getByRole('heading', {
      name: 'Generate Product Cards with JavaScript',
    }),
  ).toBeInTheDocument()
  expect(
    within(students).getAllByRole('link', { name: /^Review / }),
  ).toHaveLength(6)
  const avery = within(students)
    .getAllByRole('listitem')
    .find((row) =>
      within(row).queryByRole('link', { name: 'Review Avery Chen' }),
    )!
  expect(
    within(avery).getByRole('link', { name: 'Review Avery Chen' }),
  ).toHaveAttribute('href', '/students/avery?lesson=week-4')
  expect(avery).toHaveTextContent('Mentor: Jordan Rivera')
  expect(avery).toHaveTextContent('1 of 3 deliverables present')
  expect(avery).toHaveTextContent('Not yet complete')
  expect(avery).toHaveTextContent('Developing')
  const maya = within(students)
    .getAllByRole('listitem')
    .find((row) =>
      within(row).queryByRole('link', { name: 'Review Maya Thompson' }),
    )!
  expect(maya).toHaveTextContent('Week 4 not reviewed')
  expect(maya).not.toHaveTextContent('Not yet assessed')
  const brief = screen.getByRole('region', { name: 'Lesson brief' })
  expect(
    // Verify the reading order independently of visual layout.
    students.compareDocumentPosition(brief) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  for (const topic of lessons[3].briefTopics!) {
    expect(within(brief).getByText(topic)).toBeInTheDocument()
  }
  for (const deliverable of lessons[3].deliverables) {
    expect(within(brief).getByText(deliverable.description)).toBeInTheDocument()
  }
  expect(
    within(brief).getByRole('link', { name: 'Full lesson guide' }),
  ).toHaveAttribute('href', '/curriculum/week-4')
  const glance = screen.getByRole('region', { name: 'Class at a glance' })
  expect(
    within(glance).getByText('Work completion is separate from understanding.'),
  ).toBeInTheDocument()
  expect(
    within(glance).getByRole('img', {
      name: '1 complete, 1 not yet complete, 4 not checked',
    }),
  ).toBeInTheDocument()
  for (const [label, status] of [
    ['1 Complete', 'complete'],
    ['1 Not yet complete', 'not_yet_complete'],
    ['4 Not checked', 'not_checked'],
  ]) {
    expect(within(glance).getByRole('link', { name: label })).toHaveAttribute(
      'href',
      `/students?school=school-maple&status=${status}`,
    )
  }
  expect(
    within(glance).getByRole('link', { name: 'View roster' }),
  ).toHaveAttribute('href', '/students?school=school-maple')
  expectNoTeachingControls()
  expect(
    screen.queryByRole('button', {
      name: /Set week|Move to Week/,
    }),
  ).not.toBeInTheDocument()
  expect(screen.queryByText('Coaching practices')).not.toBeInTheDocument()
  expect(
    screen.queryByRole('link', { name: /^Lesson \d+:/ }),
  ).not.toBeInTheDocument()
})

it('caps the list at eight students with a link to the rest', async () => {
  mockSearch = 'school=school-maple'
  const rows = [
    ...roster.students,
    ...roster.students
      .slice(0, 4)
      .map((row, i) => ({ ...row, id: `extra-${i}` })),
  ]
  fetchRoster.mockResolvedValue(response({ ...roster, students: rows }))
  renderPage()
  const region = await screen.findByRole('region', {
    name: 'Students at Maple Grove',
  })
  expect(
    within(region).getAllByRole('link', { name: /^Review / }),
  ).toHaveLength(8)
  expect(
    within(region).getByRole('link', {
      name: 'View all 10 students at Maple Grove',
    }),
  ).toHaveAttribute('href', '/students?school=school-maple')
})

it('shows the real lesson brief and an empty roster for a school without students', async () => {
  mockSearch = 'school=test-school'
  fetchRoster.mockResolvedValue(
    response({
      schools: [
        { id: 'test-school', name: 'Test school', currentLessonId: 'week-4' },
      ],
      students: [],
    }),
  )
  renderPage()
  expect(
    await screen.findByText('No students at Test school yet.'),
  ).toBeInTheDocument()
  expect(
    screen.getByRole('region', { name: 'Lesson brief' }),
  ).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Add student' })).toHaveAttribute(
    'href',
    '/students?school=test-school',
  )
  expect(screen.getByRole('link', { name: 'View students' })).toHaveAttribute(
    'href',
    '/students?school=test-school',
  )
  expect(
    screen.queryByRole('region', { name: 'Class at a glance' }),
  ).not.toBeInTheDocument()
})

it('offers Retry when the roster cannot be loaded', async () => {
  mockSearch = 'school=school-maple'
  fetchRoster
    .mockResolvedValueOnce(response({}, 500))
    .mockResolvedValueOnce(response(roster))
  renderPage()
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Unable to load Maple Grove.',
  )
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(
    await screen.findByRole('region', { name: 'Students at Maple Grove' }),
  ).toBeInTheDocument()
})

it('never shows a late response under a newly chosen school', async () => {
  mockSearch = 'school=school-maple'
  let finish: (value: Response) => void = () => {}
  fetchRoster
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    .mockResolvedValueOnce(
      response({
        schools: [
          { id: 'school-lake', name: 'Lakeside', currentLessonId: 'week-2' },
        ],
        students: [],
      }),
    )
  renderPage()
  await waitFor(() =>
    expect(fetchRoster).toHaveBeenCalledWith(
      '/api/roster?school=school-maple',
      expect.anything(),
    ),
  )
  fireEvent.change(screen.getByLabelText('School'), {
    target: { value: 'school-lake' },
  })
  await screen.findByText('No students at Lakeside yet.')
  await act(async () => {
    finish(response(roster))
  })
  await waitFor(() =>
    expect(screen.queryByText('Avery Chen')).not.toBeInTheDocument(),
  )
  expect(
    screen.getByRole('region', { name: 'Students at Lakeside' }),
  ).toBeInTheDocument()
})

it('leaves stored school selection untouched when loading schools fails and retries the list', async () => {
  mockSearch = 'school=school-maple'
  window.localStorage.setItem('t2e.overview.school', 'school-lake')
  jest.mocked(fetch).mockResolvedValueOnce(response({}, 500))
  fetchRoster.mockResolvedValue(response(roster))

  renderPage()
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Unable to load schools.',
  )
  expect(window.localStorage.getItem('t2e.overview.school')).toBe('school-lake')
  expect(fetchRoster).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(
    await screen.findByRole('region', { name: 'Students at Maple Grove' }),
  ).toBeInTheDocument()
})
