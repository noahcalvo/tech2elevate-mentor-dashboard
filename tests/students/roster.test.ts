import { buildRoster, countWork } from '@/features/students/roster'
import { sampleSchoolRows } from '../fixtures/sampleSchool'

it('derives the Maple Grove week 4 counts', () => {
  expect(countWork(buildRoster(sampleSchoolRows))).toEqual({
    complete: 1,
    not_yet_complete: 1,
    not_checked: 4,
  })
})

it("describes each student's work and understanding", () => {
  const rows = buildRoster(sampleSchoolRows)
  expect(rows.map((row) => row.id)).toEqual([
    'avery',
    'elijah',
    'maya',
    'noah',
    'sofia',
    'zoe',
  ])
  expect(rows[0]).toMatchObject({
    work: 'not_yet_complete',
    understanding: 'developing',
    present: 1,
    total: 3,
    lessonId: 'week-4',
  })
  expect(rows[5]).toMatchObject({
    work: 'not_checked',
    understanding: null,
    present: 0,
  })
})

it('keeps understanding separate from work', () => {
  const rows = {
    ...sampleSchoolRows,
    reviews: [
      {
        studentId: 'zoe',
        lessonId: 'week-4',
        deliverables: {
          'week-4-product-list': 'not_yet_checked' as const,
          'week-4-render-products': 'not_yet_checked' as const,
          'week-4-replace-hardcoded-cards': 'not_yet_checked' as const,
        },
        understanding: 'needs_support' as const,
      },
    ],
  }
  expect(buildRoster(rows).find((row) => row.id === 'zoe')).toMatchObject({
    work: 'not_checked',
    understanding: 'needs_support',
  })
})

it('uses the requested lesson instead of the current lesson', () => {
  expect(buildRoster(sampleSchoolRows, 'week-1')[0]).toMatchObject({
    currentLessonId: 'week-4',
    lessonId: 'week-1',
    work: 'not_checked',
    total: 1,
  })
})
