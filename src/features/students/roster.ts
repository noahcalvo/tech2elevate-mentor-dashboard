import { lessons } from '@/features/curriculum/lessons'
import {
  deliverableSummary,
  lessonStatus,
} from '@/features/curriculum/progress'
import type { LessonStatus } from '@/features/curriculum/progress'
import type { UnderstandingState } from '@/features/curriculum/understanding'
import type { RosterRows } from '@/server/storage/schools'

export type RosterRow = {
  id: string
  name: string
  mentorName: string
  schoolId: string
  schoolName: string
  currentLessonId: string
  lessonId: string
  work: LessonStatus
  understanding: UnderstandingState | null
  present: number
  total: number
}

export function buildRoster(rows: RosterRows, lessonId?: string): RosterRow[] {
  return [...rows.students]
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) ||
        a.id.localeCompare(b.id),
    )
    .map((student) => {
      const school = rows.schools.find((item) => item.id === student.schoolId)
      if (!school) throw new Error('Student school not found')
      const selectedLessonId = lessonId ?? school.currentLessonId
      const lesson = lessons.find((item) => item.id === selectedLessonId)
      if (!lesson) throw new Error('Lesson not found')
      const review = rows.reviews.find(
        (item) =>
          item.studentId === student.id && item.lessonId === selectedLessonId,
      )
      return {
        ...student,
        schoolName: school.name,
        currentLessonId: school.currentLessonId,
        lessonId: selectedLessonId,
        work: lessonStatus(lesson, review?.deliverables),
        understanding: review?.understanding ?? null,
        ...deliverableSummary(lesson, review?.deliverables),
      }
    })
}

export function countWork(
  rows: readonly RosterRow[],
): Record<LessonStatus, number> {
  const counts: Record<LessonStatus, number> = {
    complete: 0,
    not_yet_complete: 0,
    not_checked: 0,
  }
  for (const row of rows) counts[row.work]++
  return counts
}
