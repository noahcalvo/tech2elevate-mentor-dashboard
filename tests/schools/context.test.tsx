import { fireEvent, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'

import { resolveSchool } from '../../src/features/schools/context'
import { useSchoolContext } from '../../src/features/schools/useSchoolContext'
import { SchoolContextSelector } from '../../src/components/SchoolContextSelector'
import { ViewerProvider } from '../../src/components/ViewerProvider'
import { testClientViewer } from '../helpers/viewer'
import type { School } from '../../src/server/storage/schools'

const schools = [
  { id: 'school-maple', name: 'Maple Grove', currentLessonId: 'week-4' },
  { id: 'school-lake', name: 'Lakeside', currentLessonId: 'week-2' },
]

let mockSearch = ''
const mockReplace = jest.fn()
const mockRouter = { replace: mockReplace }
jest.mock('next/navigation', () => ({
  usePathname: () => '/students',
  useSearchParams: () => new URLSearchParams(mockSearch),
  useRouter: () => mockRouter,
}))

beforeEach(() => {
  mockSearch = ''
  mockReplace.mockClear()
  window.localStorage.clear()
})

it.each([
  [null, null, false, null],
  [null, 'school-maple', false, 'school-maple'],
  ['school-lake', 'school-maple', false, 'school-lake'],
  ['nowhere', 'school-maple', false, 'school-maple'],
  ['all', null, true, 'all'],
  [null, null, true, 'all'],
  ['nowhere', null, true, 'all'],
] as const)(
  'resolves link %s and remembered %s',
  (linked, remembered, allowAll, expected) => {
    expect(resolveSchool(schools, linked, remembered, { allowAll })).toBe(
      expected,
    )
  },
)

it('automatically selects the sole school in the loaded list', () => {
  expect(resolveSchool([schools[1]], 'absent', 'unknown')).toBe('school-lake')
})

function SchoolControl({ loaded = schools }: { loaded?: School[] | null }) {
  const { school, setSchool } = useSchoolContext(loaded, { allowAll: true })
  return (
    <SchoolContextSelector
      schools={loaded}
      value={school}
      onChange={setSchool}
      allowAll
    />
  )
}

it('adds the remembered school to the link and keeps other query values', () => {
  mockSearch = 'view=progress'
  window.localStorage.setItem('t2e.overview.school', 'school-maple')
  render(<SchoolControl />)
  expect(mockReplace).toHaveBeenCalledWith(
    '/students?view=progress&school=school-maple',
    { scroll: false },
  )
  expect(screen.getByLabelText('School')).toHaveValue('school-maple')
})

it('remembers a chosen school but never All schools', () => {
  mockSearch = 'view=progress'
  render(<SchoolControl />)
  fireEvent.change(screen.getByLabelText('School'), {
    target: { value: 'school-lake' },
  })
  expect(window.localStorage.getItem('t2e.overview.school')).toBe('school-lake')
  expect(mockReplace).toHaveBeenLastCalledWith(
    '/students?view=progress&school=school-lake',
    { scroll: false },
  )
  fireEvent.change(screen.getByLabelText('School'), {
    target: { value: 'all' },
  })
  expect(window.localStorage.getItem('t2e.overview.school')).toBe('school-lake')
  expect(mockReplace).toHaveBeenLastCalledWith(
    '/students?view=progress&school=all',
    { scroll: false },
  )
})

it('does not select a linked school or overwrite storage before schools load', () => {
  mockSearch = 'school=school-maple'
  window.localStorage.setItem('t2e.overview.school', 'unlisted-school')
  const view = render(<SchoolControl loaded={null} />)

  expect(screen.getByLabelText('School')).toHaveValue('')
  expect(window.localStorage.getItem('t2e.overview.school')).toBe(
    'unlisted-school',
  )
  expect(mockReplace).not.toHaveBeenCalled()
  view.rerender(<SchoolControl />)
  expect(screen.getByLabelText('School')).toHaveValue('school-maple')
  expect(window.localStorage.getItem('t2e.overview.school')).toBe(
    'school-maple',
  )
})

it("clears a remembered school that is not in the user's list and falls back to the sole school", () => {
  window.localStorage.setItem('t2e.overview.school', 'unlisted-school')
  render(<SchoolControl loaded={[schools[1]]} />)
  expect(screen.getByLabelText('School')).toHaveValue('school-lake')
  expect(window.localStorage.getItem('t2e.overview.school')).toBeNull()
})

it('shows the not-assigned empty state with zero schools', () => {
  mockSearch = 'school=all'
  window.localStorage.setItem('t2e.overview.school', 'unlisted-school')
  const view = render(
    <ViewerProvider viewer={{ ...testClientViewer(), memberships: [] }}>
      <SchoolControl loaded={[]} />
    </ViewerProvider>,
  )
  expect(
    screen.getByText(
      "You're not assigned to a school yet. Ask a school admin for an invite link.",
    ),
  ).toBeInTheDocument()
  expect(screen.queryByRole('link')).not.toBeInTheDocument()
  expect(window.localStorage.getItem('t2e.overview.school')).toBeNull()

  view.rerender(
    <ViewerProvider
      viewer={{ ...testClientViewer(), programOwner: true, memberships: [] }}
    >
      <SchoolControl loaded={[]} />
    </ViewerProvider>,
  )
  expect(screen.getByRole('link')).toHaveAttribute('href', '/schools')
})
