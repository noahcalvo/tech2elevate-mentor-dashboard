import { buildSchoolProgress } from '../../src/features/schools/progress'
import { lessons } from '../../src/features/curriculum/lessons'

const allPresent = (lessonId: string) =>
  Object.fromEntries(
    lessons
      .find((lesson) => lesson.id === lessonId)!
      .deliverables.map((deliverable) => [deliverable.id, 'present' as const]),
  )

describe('buildSchoolProgress', () => {
  const students = [
    { id: 's2', name: 'Riley Example' },
    { id: 's1', name: 'avery Example' },
  ]

  it('sorts students by name and covers only weeks through the current one', () => {
    const progress = buildSchoolProgress('week-2', students, [])

    expect(progress.map((student) => student.name)).toEqual([
      'avery Example',
      'Riley Example',
    ])
    for (const student of progress) {
      expect(Object.keys(student.statuses)).toEqual(['week-1', 'week-2'])
    }
  })

  it('marks lessons without reviews as not checked and derives other statuses', () => {
    const progress = buildSchoolProgress('week-2', students, [
      {
        studentId: 's1',
        lessonId: 'week-1',
        deliverables: allPresent('week-1'),
      },
    ])

    expect(progress[0].statuses).toEqual({
      'week-1': 'complete',
      'week-2': 'not_checked',
    })
    expect(progress[1].statuses).toEqual({
      'week-1': 'not_checked',
      'week-2': 'not_checked',
    })
  })
})
