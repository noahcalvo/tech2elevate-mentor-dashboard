import { lessonsThrough } from '@/features/curriculum/lessons'
import { lessonStatus } from '@/features/curriculum/progress'

import type {
  DeliverableState,
  LessonStatus,
} from '@/features/curriculum/progress'

export type StudentProgress = {
  id: string
  name: string
  statuses: Record<string, LessonStatus>
}

type Review = {
  studentId: string
  lessonId: string
  deliverables: Record<string, DeliverableState>
}

export function buildSchoolProgress(
  currentLessonId: string,
  students: { id: string; name: string }[],
  reviews: Review[],
): StudentProgress[] {
  const lessons = lessonsThrough(currentLessonId)
  return [...students]
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) ||
        a.id.localeCompare(b.id),
    )
    .map((student) => {
      const own = reviews.filter((review) => review.studentId === student.id)
      return {
        id: student.id,
        name: student.name,
        statuses: Object.fromEntries(
          lessons.map((lesson) => [
            lesson.id,
            lessonStatus(
              lesson,
              own.find((review) => review.lessonId === lesson.id)?.deliverables,
            ),
          ]),
        ),
      }
    })
}
