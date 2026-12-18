import { lessons } from '@/features/curriculum/lessons'
import type { ReviewView } from './types'

export function parseReviewView(value: string | null): ReviewView {
  return value === 'progress' || value === 'record' ? value : 'review'
}

export function resolveReviewLesson(
  requested: string | null,
  schoolCurrentLessonId?: string,
): string {
  if (lessons.some((lesson) => lesson.id === requested)) {
    return requested as string
  }
  if (lessons.some((lesson) => lesson.id === schoolCurrentLessonId)) {
    return schoolCurrentLessonId as string
  }
  return 'week-1'
}

export function reviewHref(
  studentId: string,
  lessonId: string,
  view: ReviewView = 'review',
): string {
  const base = `/students/${encodeURIComponent(studentId)}?lesson=${encodeURIComponent(lessonId)}`
  return view === 'review' ? base : `${base}&view=${view}`
}
