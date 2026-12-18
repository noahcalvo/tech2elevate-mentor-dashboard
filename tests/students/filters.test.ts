import {
  applyStudentFilters,
  hasActiveFilters,
  parseStudentFilters,
  withStudentFilters,
} from '@/features/students/filters'
import {
  rememberRosterUrl,
  rosterReturnUrl,
} from '@/features/students/returnTo'
import { buildRoster } from '@/features/students/roster'
import { sampleSchoolRows } from '../fixtures/sampleSchool'

it('defaults invalid and absent filters', () => {
  const expected = {
    q: '',
    mentor: '',
    status: 'all',
    view: 'current',
    lesson: null,
  }
  expect(parseStudentFilters(new URLSearchParams())).toEqual(expected)
  expect(
    parseStudentFilters(new URLSearchParams('status=bad&view=bad&lesson=bad')),
  ).toEqual(expected)
})

it('filters by mentor search and work status', () => {
  const rows = buildRoster(sampleSchoolRows)
  expect(
    applyStudentFilters(
      rows,
      parseStudentFilters(new URLSearchParams('q=jordan')),
    ).map((row) => row.id),
  ).toEqual(['avery', 'maya'])
  expect(
    applyStudentFilters(
      rows,
      parseStudentFilters(new URLSearchParams('status=not_checked')),
    ),
  ).toHaveLength(4)
  expect(
    hasActiveFilters(
      parseStudentFilters(new URLSearchParams('view=progress&lesson=week-1')),
    ),
  ).toBe(false)
})

it('writes filters without removing school and drops defaults', () => {
  const params = new URLSearchParams(
    'school=school-maple&q=old&status=complete&view=progress&lesson=week-1',
  )
  expect(
    withStudentFilters(
      params,
      parseStudentFilters(new URLSearchParams()),
    ).toString(),
  ).toBe('school=school-maple')
})

it('only returns a stored roster URL, never an external or student URL', () => {
  for (const url of ['https://example.com', '/students/abc', '/studentsx']) {
    rememberRosterUrl(url)
    expect(rosterReturnUrl('school-maple')).toBe(
      '/students?school=school-maple',
    )
  }
  rememberRosterUrl('/students?school=all&q=avery')
  expect(rosterReturnUrl('school-maple')).toBe('/students?school=all&q=avery')
})
