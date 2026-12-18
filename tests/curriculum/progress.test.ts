import {
  deliverableSummary,
  isLessonComplete,
  lessonStatus,
  lessonStatusLabels,
} from '../../src/features/curriculum/progress'
import { lessons } from '../../src/features/curriculum/lessons'

import type { Lesson } from '../../src/features/curriculum/lessons'

it('counts all present deliverables including optional work', () => {
  const week4 = lessons.find((lesson) => lesson.id === 'week-4')!
  expect(
    deliverableSummary(week4, {
      'week-4-product-list': 'present',
      'week-4-render-products': 'not_yet_complete',
    }),
  ).toEqual({ present: 1, total: 3 })
  expect(deliverableSummary(week4)).toEqual({ present: 0, total: 3 })
  expect(
    deliverableSummary(
      week4,
      Object.fromEntries(week4.deliverables.map(({ id }) => [id, 'present'])),
    ),
  ).toEqual({ present: 3, total: 3 })
})

describe('lesson completion', () => {
  it('does not complete a lesson with no required deliverables', () => {
    expect(isLessonComplete([])).toBe(false)
  })

  it('completes a lesson only when every required deliverable is present', () => {
    expect(isLessonComplete(['present', 'present'])).toBe(true)
    expect(isLessonComplete(['present', 'not_yet_checked'])).toBe(false)
    expect(isLessonComplete(['present', 'not_yet_complete'])).toBe(false)
  })

  it('becomes incomplete if a present deliverable is marked incomplete', () => {
    expect(isLessonComplete(['present', 'present'])).toBe(true)
    expect(isLessonComplete(['present', 'not_yet_complete'])).toBe(false)
  })
})

describe('lesson status', () => {
  const lesson: Lesson = {
    id: 'week-x',
    title: 'Example',
    description: 'Example lesson.',
    sourceUrl: 'https://tech2elevate.com/curriculum/week_x/lesson',
    topics: ['Example topic'],
    deliverables: [
      { id: 'a', description: 'A', required: true },
      { id: 'b', description: 'B', required: true },
      { id: 'c', description: 'C', required: false },
    ],
  }

  it('is not checked without a review or with nothing checked yet', () => {
    expect(lessonStatus(lesson, undefined)).toBe('not_checked')
    expect(
      lessonStatus(lesson, { a: 'not_yet_checked', b: 'not_yet_checked' }),
    ).toBe('not_checked')
    expect(lessonStatus(lesson, { c: 'present' })).toBe('not_checked')
  })

  it('is not yet complete once checking has started but required work is not all present', () => {
    expect(lessonStatus(lesson, { a: 'present' })).toBe('not_yet_complete')
    expect(lessonStatus(lesson, { a: 'present', b: 'not_yet_checked' })).toBe(
      'not_yet_complete',
    )
    expect(lessonStatus(lesson, { a: 'not_yet_complete' })).toBe(
      'not_yet_complete',
    )
  })

  it('is complete when every required deliverable is present, ignoring optional ones', () => {
    expect(
      lessonStatus(lesson, {
        a: 'present',
        b: 'present',
        c: 'not_yet_checked',
      }),
    ).toBe('complete')
  })

  it('labels every status', () => {
    expect(lessonStatusLabels).toEqual({
      complete: 'Complete',
      not_yet_complete: 'Not yet complete',
      not_checked: 'Not checked',
    })
  })
})
