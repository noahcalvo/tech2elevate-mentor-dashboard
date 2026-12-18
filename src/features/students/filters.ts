import { weekNumber } from '@/features/curriculum/lessons'
import type { LessonStatus } from '@/features/curriculum/progress'
import type { RosterRow } from './roster'

export type StudentView = 'current' | 'progress'
export type WorkFilter = 'all' | LessonStatus
export type StudentFilters = {
  q: string
  mentor: string
  status: WorkFilter
  view: StudentView
  lesson: string | null
}

export function parseStudentFilters(params: URLSearchParams): StudentFilters {
  const status = params.get('status')
  const view = params.get('view')
  const lesson = params.get('lesson')
  return {
    q: params.get('q') ?? '',
    mentor: params.get('mentor') ?? '',
    status:
      status === 'complete' ||
      status === 'not_yet_complete' ||
      status === 'not_checked'
        ? status
        : 'all',
    view: view === 'progress' ? 'progress' : 'current',
    lesson: lesson && weekNumber(lesson) !== undefined ? lesson : null,
  }
}

export function withStudentFilters(
  params: URLSearchParams,
  filters: StudentFilters,
): URLSearchParams {
  const next = new URLSearchParams(params)
  for (const [key, value] of Object.entries({
    q: filters.q,
    mentor: filters.mentor,
    status: filters.status === 'all' ? '' : filters.status,
    view: filters.view === 'current' ? '' : filters.view,
    lesson: filters.lesson,
  })) {
    if (value) next.set(key, value)
    else next.delete(key)
  }
  return next
}

export function applyStudentFilters(
  rows: readonly RosterRow[],
  filters: StudentFilters,
): RosterRow[] {
  const query = filters.q.trim().toLowerCase()
  return rows.filter(
    (row) =>
      (!query ||
        row.name.toLowerCase().includes(query) ||
        row.mentorName.toLowerCase().includes(query)) &&
      (!filters.mentor || row.mentorName === filters.mentor) &&
      (filters.status === 'all' || row.work === filters.status),
  )
}

export function hasActiveFilters(filters: StudentFilters): boolean {
  return Boolean(filters.q || filters.mentor || filters.status !== 'all')
}
