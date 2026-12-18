import {
  lessons,
  lessonsThrough,
  weekNumber,
} from '../../src/features/curriculum/lessons'

describe('curriculum', () => {
  it('keeps stable, unique identifiers for the lessons and deliverables', () => {
    expect(lessons.map((lesson) => lesson.id)).toEqual([
      'week-1',
      'week-2',
      'week-3',
      'week-4',
      'week-5',
      'week-6',
      'week-7',
      'week-8',
    ])

    const deliverableIds = lessons.flatMap((lesson) =>
      lesson.deliverables.map((deliverable) => deliverable.id),
    )
    expect(deliverableIds).toEqual([
      'week-1-live-preview',
      'week-2-product-card',
      'week-2-product-grid',
      'week-3-styled-products',
      'week-3-cart-section',
      'week-4-product-list',
      'week-4-render-products',
      'week-4-replace-hardcoded-cards',
      'week-5-add-to-cart',
      'week-5-click-event',
      'week-5-cart-array',
      'week-6-quantity',
      'week-6-total',
      'week-7-remove',
      'week-7-update-total',
      'week-7-remove-button',
      'week-8-working-cart',
      'week-8-personalization',
    ])
    expect(new Set(deliverableIds).size).toBe(deliverableIds.length)
  })

  it('links each lesson to its source and gives mentors a required deliverable', () => {
    for (const lesson of lessons) {
      expect(lesson.sourceUrl).toMatch(
        /^https:\/\/tech2elevate\.com\/curriculum\//,
      )
      expect(
        lesson.deliverables.some((deliverable) => deliverable.required),
      ).toBe(true)
    }
  })

  it('lists topics for every lesson', () => {
    for (const lesson of lessons) {
      expect(lesson.topics.length).toBeGreaterThan(0)
    }
  })

  it('gives only week 4 a grouped brief', () => {
    expect(
      lessons.filter((lesson) => lesson.briefTopics).map((lesson) => lesson.id),
    ).toEqual(['week-4'])
    expect(lessons[3].briefTopics).toEqual([
      'Link JavaScript to HTML',
      'Variables, objects, functions and product arrays',
      'Select DOM elements, loop with forEach, insert HTML using innerHTML',
    ])
    expect(
      lessons[3].briefTopics?.every((line) => line.trim().length > 0),
    ).toBe(true)
  })

  it('numbers weeks from one and lists lessons through a week', () => {
    expect(weekNumber('week-3')).toBe(3)
    expect(weekNumber('nope')).toBeUndefined()
    expect(lessonsThrough('week-2').map((lesson) => lesson.id)).toEqual([
      'week-1',
      'week-2',
    ])
    expect(lessonsThrough('nope')).toEqual([])
  })
})
