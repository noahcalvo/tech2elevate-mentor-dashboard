import { lessons, weekNumber } from '@/features/curriculum/lessons'
import {
  notYetAssessedLabel,
  understandingOptions,
} from '@/features/curriculum/understanding'
import type { Audit } from './types'
import type { School } from '@/server/storage/schools'

const deliverableLabels: Record<string, string> = {
  not_yet_checked: 'Not yet checked',
  present: 'Present',
  not_yet_complete: 'Not yet complete',
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

export function describeAuditEvent(event: Audit, schools: readonly School[]) {
  const before = record(event.before)
  const after = record(event.after)
  const lesson = lessons.find(
    (item) => item.id === (after.lessonId ?? before.lessonId),
  )
  const summary =
    event.action === 'lesson.reviewed'
      ? lesson
        ? `Reviewed Week ${weekNumber(lesson.id)}: ${lesson.title}`
        : 'Lesson reviewed'
      : ((
          {
            'student.created': 'Student created',
            'student.updated': 'Student updated',
            'student.archived': 'Student archived',
            'student.restored': 'Student restored',
          } as Record<string, string>
        )[event.action] ?? 'Student change')
  const details: string[] = []
  function add(
    label: string,
    oldValue: string | undefined,
    newValue: string | undefined,
  ) {
    if (newValue === undefined || oldValue === newValue) return
    details.push(
      `${label}: ${oldValue === undefined ? '' : `${oldValue} → `}${newValue}`,
    )
  }
  const text = (value: unknown) =>
    typeof value === 'string' ? value : undefined
  const school = (value: unknown) =>
    typeof value === 'string'
      ? (schools.find((item) => item.id === value)?.name ?? value)
      : undefined
  const archived = (value: unknown) =>
    typeof value === 'boolean' ? (value ? 'Yes' : 'No') : undefined
  const understanding = (value: unknown) =>
    value === 'not_yet_assessed'
      ? notYetAssessedLabel
      : understandingOptions.find((option) => option.value === value)?.label
  add('Student', text(before.name), text(after.name))
  add('Mentor', text(before.mentorName), text(after.mentorName))
  add('School', school(before.schoolId), school(after.schoolId))
  add('Archived', archived(before.archived), archived(after.archived))
  add(
    'Understanding',
    understanding(before.understanding),
    understanding(after.understanding),
  )
  const oldDeliverables = record(before.deliverables)
  const newDeliverables = record(after.deliverables)
  for (const [id, value] of Object.entries(newDeliverables)) {
    const description =
      lesson?.deliverables.find((item) => item.id === id)?.description ??
      'Deliverable'
    add(
      description,
      deliverableLabels[String(oldDeliverables[id])],
      deliverableLabels[String(value)],
    )
  }
  // Only the fact of a change is recorded, never the Next step text.
  if (after.nextStepChanged === true) details.push('Next step updated')
  return {
    when: new Date(event.createdAt).toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }),
    actor: event.actorName,
    summary,
    details,
  }
}
