import { fireEvent, render, screen, within } from '@testing-library/react'

import CurriculumPage from '../../src/app/(workspace)/curriculum/page'
import { LessonDetail } from '../../src/features/curriculum/LessonDetail'
import { MentorGuide } from '../../src/features/curriculum/MentorGuide'
import { lessons } from '../../src/features/curriculum/lessons'
import { expectNoTeachingControls } from '../helpers/noTeachingControls'

let search = ''
const mockReplace = jest.fn()
jest.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(search),
  usePathname: () => '/curriculum',
  useRouter: () => ({ replace: mockReplace }),
}))

beforeEach(() => {
  search = ''
  mockReplace.mockClear()
  localStorage.clear()
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => [
      { id: 'school-maple', name: 'Maple Grove', currentLessonId: 'week-4' },
    ],
  })
})

afterEach(() => {
  window.history.replaceState(null, '', window.location.pathname)
})

it("lists every lesson in order and marks the school's active week", async () => {
  search = 'school=school-maple'
  render(<CurriculumPage />)
  expect(
    screen.getByRole('heading', { level: 1, name: 'Curriculum' }),
  ).toBeInTheDocument()
  const links = screen.getAllByRole('link', { name: /^Lesson \d+:/ })
  expect(links.map((link) => link.getAttribute('href'))).toEqual(
    lessons.map((lesson) => `/curriculum/${lesson.id}`),
  )
  await screen.findByText('Currently teaching')
  const table = screen.getByRole('table', { name: 'Lessons' })
  expect(
    within(table).getByRole('columnheader', { name: 'Teaching status' }),
  ).toBeInTheDocument()
  expect(
    within(table).getByRole('row', { name: /Week 4.*Currently teaching/i }),
  ).toBeInTheDocument()
  expect(within(table).getAllByText('Currently teaching')).toHaveLength(1)
  expect(within(table).getAllByText('Previously taught')).toHaveLength(3)
  expect(within(table).getAllByText('Upcoming')).toHaveLength(4)
  expectNoTeachingControls()
})

it('switches the displayed teaching week without changing either school’s active week', async () => {
  search = 'school=school-maple'
  jest.mocked(fetch).mockResolvedValue({
    ok: true,
    json: async () => [
      { id: 'school-maple', name: 'Maple Grove', currentLessonId: 'week-4' },
      { id: 'school-lake', name: 'Lakeside', currentLessonId: 'week-2' },
    ],
  } as Response)
  render(<CurriculumPage />)

  const schoolPicker = await screen.findByRole('combobox', { name: 'School' })
  const table = within(screen.getByRole('table', { name: 'Lessons' }))
  expect(schoolPicker).toHaveDisplayValue('Maple Grove')
  expect(
    table.getByRole('row', { name: /Week 4.*Currently teaching/i }),
  ).toBeInTheDocument()
  expect(
    table.getByRole('row', { name: /Week 2.*Previously taught/i }),
  ).toBeInTheDocument()

  fireEvent.change(schoolPicker, { target: { value: 'school-lake' } })
  expect(schoolPicker).toHaveDisplayValue('Lakeside')
  expect(mockReplace).toHaveBeenLastCalledWith(
    '/curriculum?school=school-lake',
    { scroll: false },
  )
  expect(
    table.getByRole('row', { name: /Week 2.*Currently teaching/i }),
  ).toBeInTheDocument()
  expect(
    table.getByRole('row', { name: /Week 4.*Upcoming/i }),
  ).toBeInTheDocument()

  fireEvent.change(schoolPicker, { target: { value: 'school-maple' } })
  expect(mockReplace).toHaveBeenLastCalledWith(
    '/curriculum?school=school-maple',
    { scroll: false },
  )
  expect(
    table.getByRole('row', { name: /Week 4.*Currently teaching/i }),
  ).toBeInTheDocument()
  expect(
    table.getByRole('row', { name: /Week 2.*Previously taught/i }),
  ).toBeInTheDocument()
  expect(
    jest
      .mocked(fetch)
      .mock.calls.map(([url, init]) => [url, init?.method ?? 'GET']),
  ).toEqual([['/api/schools', 'GET']])
})

it('shows no current week without a school or when schools cannot load', async () => {
  const { unmount } = render(<CurriculumPage />)
  expect(screen.queryByText('Currently teaching')).not.toBeInTheDocument()
  unmount()
  search = 'school=school-maple'
  global.fetch = jest.fn().mockRejectedValue(new Error('offline'))
  render(<CurriculumPage />)
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(screen.getAllByRole('link', { name: /^Lesson \d+:/ })).toHaveLength(8)
  expect(screen.queryByText('Currently teaching')).not.toBeInTheDocument()
})

it('keeps the mentor guide collapsed with all four practices', async () => {
  search = 'school=school-maple'
  render(<CurriculumPage />)
  await screen.findByText('Currently teaching')
  const button = screen.getByRole('button', { name: 'Mentor guide' })
  expect(button).toHaveAttribute('aria-expanded', 'false')
  fireEvent.click(button)
  expect(button).toHaveAttribute('aria-expanded', 'true')
  for (const title of [
    'Ask them to explain it',
    'Let them drive',
    'Welcome them back after a missed session',
    'End with one specific next step',
  ]) {
    expect(screen.getByText(title)).toBeInTheDocument()
  }
  expect(screen.getAllByText('Try saying')).toHaveLength(4)
})

it('opens the mentor guide when its hash is present on mount', () => {
  window.location.hash = '#mentor-guide'
  render(<MentorGuide />)
  expect(screen.getByRole('button', { name: 'Mentor guide' })).toHaveAttribute(
    'aria-expanded',
    'true',
  )
})

it('opens the mentor guide when the hash changes to its anchor', () => {
  render(<MentorGuide />)
  const button = screen.getByRole('button', { name: 'Mentor guide' })
  expect(button).toHaveAttribute('aria-expanded', 'false')
  window.history.replaceState(null, '', '#mentor-guide')
  fireEvent(window, new HashChangeEvent('hashchange'))
  expect(button).toHaveAttribute('aria-expanded', 'true')
})

it('shows every canonical topic and deliverable with neutral numbered markers', () => {
  render(<LessonDetail lesson={lessons[3]} />)
  expect(
    screen.getByRole('heading', {
      level: 1,
      name: 'Generate Product Cards with JavaScript',
    }),
  ).toBeInTheDocument()
  expect(screen.getByText('Week 4 of 8')).toBeInTheDocument()
  const topics = screen
    .getByRole('heading', { name: 'What students will learn' })
    .closest('section')!
  const builds = screen
    .getByRole('heading', { name: 'What students should build' })
    .closest('section')!
  expect(within(topics).getAllByRole('listitem')).toHaveLength(8)
  expect(within(builds).getAllByRole('listitem')).toHaveLength(3)
  for (const topic of lessons[3].topics) {
    expect(within(topics).getByText(topic)).toBeInTheDocument()
  }
  for (const item of lessons[3].deliverables) {
    expect(within(builds).getByText(item.description)).toBeInTheDocument()
  }
  const deliverables = within(builds).getByRole('list')
  expect(deliverables.tagName).toBe('OL')
  expect(within(deliverables).queryByRole('checkbox')).not.toBeInTheDocument()
  expect(deliverables).not.toHaveTextContent(
    /\b(complete|completed|checked)\b/i,
  )
  expectNoTeachingControls()
  expect(
    screen.getByText(
      'Ask students to explain or apply the idea in their own words. A working storefront is not proof of understanding.',
    ),
  ).toBeInTheDocument()
})

it('links to reviewing a student and presenter materials for this lesson', () => {
  render(<LessonDetail lesson={lessons[3]} />)
  expect(
    screen.getByRole('link', { name: 'Review a student' }),
  ).toHaveAttribute('href', '/students?lesson=week-4')
  expect(
    screen.getByRole('link', { name: 'Presenter materials' }),
  ).toHaveAttribute('href', '/present?lesson=week-4')
  expect(screen.getByRole('link', { name: 'Mentor guide' })).toHaveAttribute(
    'href',
    '/curriculum#mentor-guide',
  )
  expect(
    screen.getByRole('link', {
      name: 'View Generate Product Cards with JavaScript lesson on tech2elevate.com',
    }),
  ).toHaveAttribute('href', 'https://tech2elevate.com/curriculum/week_4/lesson')
  expect(
    screen.getByText(
      'If we add a new product to the list, what happens on the page, and why?',
    ),
  ).toBeInTheDocument()
  expectNoTeachingControls()
})

it.each([
  [
    'week-7',
    'When you click Remove, how does your code know which item to change, and when does the item disappear completely?',
  ],
  [
    'week-8',
    'Pick one change you made to your cart. What did you change in the code, and why does it work?',
  ],
])('shows the approved mentor question for %s', (lessonId, question) => {
  render(<LessonDetail lesson={lessons.find(({ id }) => id === lessonId)!} />)
  expect(screen.getByText(question)).toBeInTheDocument()
})

it('does not invent a mentor prompt for lessons without one', () => {
  render(
    <LessonDetail lesson={{ ...lessons[6], understandingPrompt: undefined }} />,
  )
  expect(
    screen.getByText(
      'No suggested question has been written for this lesson yet.',
    ),
  ).toBeInTheDocument()
})
