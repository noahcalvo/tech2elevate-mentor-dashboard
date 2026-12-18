import type { Lesson } from './lessons'

export type DeliverableState =
  'not_yet_checked' | 'present' | 'not_yet_complete'

export function deliverableSummary(
  lesson: Lesson,
  deliverables?: Readonly<Record<string, DeliverableState>>,
): { present: number; total: number } {
  return {
    present: lesson.deliverables.filter(
      ({ id }) => deliverables?.[id] === 'present',
    ).length,
    total: lesson.deliverables.length,
  }
}

export function isLessonComplete(requiredStates: readonly DeliverableState[]) {
  return (
    requiredStates.length > 0 &&
    requiredStates.every((state) => state === 'present')
  )
}

export type LessonStatus = 'complete' | 'not_yet_complete' | 'not_checked'

export const lessonStatusLabels: Record<LessonStatus, string> = {
  complete: 'Complete',
  not_yet_complete: 'Not yet complete',
  not_checked: 'Not checked',
}

export function lessonStatus(
  lesson: Lesson,
  deliverables: Readonly<Record<string, DeliverableState>> | undefined,
): LessonStatus {
  const requiredStates = lesson.deliverables
    .filter((deliverable) => deliverable.required)
    .map((deliverable) => deliverables?.[deliverable.id] ?? 'not_yet_checked')

  if (isLessonComplete(requiredStates)) return 'complete'
  if (requiredStates.every((state) => state === 'not_yet_checked')) {
    return 'not_checked'
  }
  return 'not_yet_complete'
}
